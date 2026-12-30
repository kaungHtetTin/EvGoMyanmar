"""Isolated SQL file queue, multi-page exports, staff permissions and revision changes."""
from db import workspace
from accounts import fixtures
from scale import server
import scale
import shutil,subprocess,tempfile
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from openpyxl import load_workbook

scale.PORT=3232
with workspace() as env:
    subprocess.run(['node','-e',"""
const files=require('./backend/files.cjs')
;(async()=>{
  const store=await require('./backend/mysql.cjs').open()
  try{
    await files.initialize(store,process.env.EVGO_FILE_KEY)
    const {revision}=await store.current()
    await store.change(revision,s=>{
      s.expenses=Array.from({length:523},(_,index)=>({id:index+1,date:require('./schedule.js').day(),amount:100,
        category:1,categoryName:'Transport',account:'Cash',payee:'Shop',staff:'Test',reference:'TEST-'+index,note:'Trip'}))
      s.roles.find(r=>r.id===3).access=s.roles.find(r=>r.id===3).access.filter(k=>k!=='export')
    })
    await store.transact(async c=>{
      const content=await require('sharp')('assets/leaflet/images/layers.png').webp().toBuffer()
      for(let i=1;i<=47;i++)await files.save(c,'voucher',i,content,1,'Verified')
      await c.query("UPDATE evgo_files SET created_ms=1750000000000 WHERE category='voucher'")
    })
  }finally{await store.close()}
})()
"""],env=env,check=True)
    with server('.',env) as proc:
        users=fixtures(scale.PORT)
        o=users['office']
        staff=o.activate('office',2)
        restricted=o.activate('office',3)
        snapshot=o.fetch('/api/state?role=office',headers={'X-EVGO-Sync':'1','X-EVGO-Pages':'1'})
        m=snapshot['model']
        assert 'entries' not in m['accounting'] and 'expenses' not in m
        assert not any(f['category']=='voucher' for f in m['files'])
        rev=str(snapshot['revision'])
        report='/api/reports?kind=expenses&start=2020-01-01&end=2099-02-01&revision='+rev
        files='/api/file-page?revision='+rev
        for client in (users['passenger'],users['driver']):
            for url in (report,files,'/api/voucher?id=1'):client.fetch(url,status=401)
        staff.fetch(report,status=403)
        staff.fetch('/api/voucher?id=1',status=403)
        assert not staff.fetch(files+'&q=EXP-000')['items']
        restricted.fetch(report+'&export=1',status=403)
        assert restricted.fetch(report)['totalRows']==523
        for query in ('&offset=-1','&offset=0.5','&start=bad&offset=bad'):o.fetch(report+query,status=422)
        o.fetch(files+'&status=Nope',status=422)
        o.fetch(files+'&offset=-5',status=422)
        o.fetch(report.replace('expenses','bogus'),status=422)
        fileids=set()
        for offset in (0,20,40):
            data=o.fetch(files+'&status=Verified&q=EXP-000&offset='+str(offset))
            assert data['more']==(offset!=40) and len(data['items'])==(7 if offset==40 else 20)
            fileids.update(f['id'] for f in data['items'])
        assert len(fileids)==47
        assert o.fetch(files+'&q=EXP-000035')['items'][0]['owner']==35
        assert len(o.fetch(report+'&offset=20')['sections'][0]['rows'])==20
        assert len(o.fetch(report+'&export=1&offset=500')['sections'][0]['rows'])==23
        print('Role, file search, stable tie ordering, report and export limits passed')
        with sync_playwright() as pl,tempfile.TemporaryDirectory() as tmp:
            b=pl.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
            page=b.new_page(viewport={'width':390,'height':840})
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.set_default_timeout(12000)
            o.attach(page)
            page.goto(o.base+'/office/#reports')
            page.select_option('#reportKind','expenses')
            page.wait_for_selector('[data-act="expenseView:523"]')
            cards=page.inner_text('.reportCards')
            assert '52,300' in cards
            page.click('[data-act=reportNext]')
            page.wait_for_selector('[data-act="expenseView:503"]')
            assert page.inner_text('.reportCards')==cards
            assert page.locator('[data-act^="expenseView:"]').count()==20
            for action,ext in [('reportCSV','csv'),('reportExcel','xlsx')]:
                with page.expect_download() as d:page.click('[data-act='+action+']')
                path=Path(tmp)/('report.'+ext)
                d.value.save_as(path)
                if ext=='csv':assert path.read_text().count('EXP-')==523
                else:assert sum(any(str(v).startswith('EXP-') for v in row) for row in load_workbook(path).active.values)==523
            page.evaluate("""window.print=()=>{document.body.dataset.printRows=document.querySelectorAll('[data-act^="expenseView:"]').length}""")
            page.click('[data-act=reportPrint]')
            expect(page.locator('body')).to_have_attribute('data-print-rows','523')
            page.click('[data-act=reportPrev]')
            page.wait_for_selector('[data-act="expenseView:523"]')
            page.click('.syncbar [data-files]')
            page.wait_for_selector('[data-file-page="1"]')
            assert page.locator('.file-row').count()==20
            page.click('[data-file-page="1"]')
            page.wait_for_selector('[data-file-page="-1"]')
            page.click('[data-file-page="1"]')
            expect(page.locator('.file-row')).to_have_count(7)
            page.fill('#file-search','EXP-000035')
            expect(page.locator('.file-row')).to_have_count(1)
            page.click('.file-row')
            page.locator('.file-image img').evaluate('async img=>await img.decode()')
            assert not errors,errors
            b.close()
        o.send('postExpense',dict(category=1,date=o.state()['model']['expenses'][0]['date'],payee='Shop',amount=1,account='Cash',reference='changed'))
        for path in [files,report]:o.fetch(path,status=409)
        print('Mobile file queue, all 523 lines in CSV/XLSX/print, stale revision rejection passed')
    assert proc.returncode==0
    events=proc.stdout.read().splitlines()
    assert b'EVGO_DRAIN' in events and b'EVGO_STOP' in events
    print('Worker drain and clean shutdown passed')
