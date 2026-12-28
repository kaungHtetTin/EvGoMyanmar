"""Exercise the pre-file-system MySQL layout and the previous SQLite importer."""
import os, sqlite3, subprocess, tempfile
from pathlib import Path
from db import workspace
os.chdir(Path(__file__).resolve().parent.parent)
def node(code):
 return subprocess.check_output(['node','-e',code],env=env)
legacy="""
const fs=require('node:fs')
const raw=fs.readFileSync('assets/leaflet/images/marker-icon.png')
const photo='data:image/png;base64,'+raw.toString('base64')
function populate(s){
 Object.assign(s.drivers[0],{photo,licenceImg:photo,nrcImg:photo})
 s.cars[0].photo=photo
 if(!s.slips.length)s.slips.push({id:300,booking:s.bookings[0].id,amount:2000,method:'KBZPay',status:'Pending'})
 s.slips[0].image=photo
}
"""
verify="""
const assert=require('node:assert/strict')
const files=require('./backend/files.cjs')
;(async()=>{
 const db=await require('./backend/mysql.cjs').open()
 try{
 await files.initialize(db,process.env.EVGO_FILE_KEY)
 const {state}=await db.current()
 assert.equal(state.slips[0].image,'/api/proofs/'+state.slips[0].id)
 assert(!JSON.stringify(state).includes('data:image/'))
 const [[old]]=await db.pool.query('SELECT COUNT(*) n FROM evgo_proofs')
 assert.equal(old.n,0)
 const actor={kind:'office',subject:1}
 const list=await files.list(db,state,actor)
 assert.equal(list.length,5)
 for(const f of list){
  const content=await files.read(db,actor,f.id)
  assert.equal(content.toString('ascii',8,12),'WEBP')
 }
 }finally{await db.close()}
})()"""
with workspace() as env:
 node(legacy+"""
 ;(async()=>{
 const db=await require('./backend/mysql.cjs').open()
 try{
 const {state:s}=await db.current()
 populate(s)
 const slip=s.slips[0]
 slip.image='/api/proofs/'+slip.id
 await db.pool.execute("REPLACE INTO evgo_slips VALUES(?,?,?,?,?)",[slip.id,slip.booking,slip.amount,slip.status,JSON.stringify(slip)])
 for(const key of ['drivers','cars'])await db.pool.execute('UPDATE evgo_'+key+' SET details=? WHERE id=?',[JSON.stringify(s[key][0]),s[key][0].id])
 await db.pool.execute("INSERT INTO evgo_proofs VALUES(?,'image/png',?)",[slip.id,raw])
 }finally{await db.close()}
 })()""")
 node(verify)
 node(verify)
 print('Passed MySQL upgrade and repeat startup')
with workspace() as env,tempfile.TemporaryDirectory() as folder:
 filename=Path(folder)/'legacy.sqlite'
 data=node(legacy+"const s=require('./tests/fixtures.cjs').seed();populate(s);console.log(JSON.stringify(s))")
 with sqlite3.connect(filename) as conn:
  conn.execute("CREATE TABLE workspace (id INTEGER PRIMARY KEY, revision INTEGER, data TEXT)")
  conn.execute("INSERT INTO workspace VALUES(1,1,?)",(data.decode(),))
 conn.close()
 subprocess.run(['node','scripts/import-sqlite.cjs',filename],env=env,check=True)
 node(verify)
 print('Passed SQLite import to encrypted MySQL')
