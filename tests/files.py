"""Private image storage, role checks and file review against disposable MySQL."""
from db import workspace
from accounts import Client,fixtures
from pathlib import Path
import os,subprocess,base64,secrets
os.chdir(Path(__file__).resolve().parent.parent)
port=3118
png=Path('assets/leaflet/images/marker-icon.png').read_bytes()
image='data:image/png;base64,'+base64.b64encode(png).decode()
def node(code):
 return subprocess.check_output(['node','-e',code],env=env)
def upload(client,category,owner,src=image,status=200):
 data=client.send('uploadFile',dict(category=category,owner=owner,image=src),status)
 if status==200:
  return next(f for f in data['model']['files'] if f['category']==category and f['owner']==owner)
def review(f,status='Verified',note='',expected=200,actor=None):
 (actor or office).send('reviewFile',dict(id=f['id'],status=status,note=note),expected)
def approve(subject,status):
 drivers=office.state()['model']['drivers']
 next(x for x in drivers if x['id']==subject)['status']='Approved'
 office.send('approve',dict(ref=subject,changes=dict(drivers=drivers)),status)
def test():
 global office
 users=fixtures(port)
 office,p,d=users['office'],users['passenger'],users['driver']
 booking=office.activate('office',2)
 finance=office.activate('office',3)
 other=Client(port,'passenger')
 other.signup('09955588877')
 pid=p.state()['me']['id']
 upload(p,'licence',1,status=403)
 upload(other,'passengerPhoto',pid,status=403)
 upload(d,'vehicle',2,status=403)
 upload(office,'payment',300,status=403)
 upload(d,'licence',1,'data:image/png;base64,ZmFrZQ==',422)
 upload(d,'licence',1,'data:image/png;base64,'+'A'*4000200,413)
 upload(d,'nrc',1,image.replace('png','jpeg'),422)
 avatar=upload(p,'passengerPhoto',pid)
 other.fetch(avatar['url'],status=403)
 review(avatar,actor=booking,expected=403)
 review(avatar)
 assert p.state()['model']['files'][0]['status']=='Verified'
 vehicle=upload(d,'vehicle',1)
 assert vehicle['status']=='Pending'
 review(vehicle)
 upload(d,'driverPhoto',1)
 new=Client(port,'driver')
 new.signup('09933221144','New Driver')
 uid=new.state()['me']['subject']
 approve(uid,422)
 doc=upload(new,'licence',uid)
 link=doc['url']
 officeLink=link.replace('role=driver','role=office')
 d.fetch(link,status=403)
 Client(port,'driver').fetch(link,status=401)
 finance.fetch(officeLink,status=403)
 booking.fetch(officeLink,status=403)
 assert new.fetch(link)==office.fetch(officeLink)
 assert new.fetch(link)[8:12]==b'WEBP'
 review(doc,actor=new,expected=403)
 review(doc,'Re-upload',expected=422)
 review(doc,'Re-upload','Clear copy please')
 assert new.state()['model']['files'][0]['note']=='Clear copy please'
 doc2=upload(new,'licence',uid)
 new.fetch(link,status=404)
 review(doc,expected=422)
 review(doc2)
 upload(new,'licence',uid,status=422)
 approve(uid,422)
 review(upload(new,'nrc',uid))
 review(upload(new,'nrcBack',uid))
 approve(uid,200)
 assert new.state()['model']['driver']['status']=='Approved'
 print('Passed new driver verification, replacement, file validation, owner and staff access checks')
 bid=p.send('book',dict(trip=902,phone='09900000000',riders=[dict(seat='B1',name='Min Thu',phone='09900000000',pickup='A',drop='B')],parcels=0,total=50000))['result']
 p.send('transfer',dict(booking=bid,amount=5000,provider=1,proof='sample'),422)
 assert not [x for x in p.state()['model']['slips'] if x['booking']==bid]
 p.send('transfer',dict(booking=bid,amount=5000,provider=1,proof=image))
 payment=next(x for x in p.state()['model']['files'] if x['category']=='payment')
 other.fetch(payment['url'],status=403)
 review(payment,expected=403)
 finance.send('retrySlip',dict(ref=payment['owner']))
 assert next(x for x in p.state()['model']['files'] if x['id']==payment['id'])['status']=='Re-upload'
 slip=office.send('send',dict(ref=bid,slip=dict(provider=1,method='KBZPay',amount=5500,image=image)))['model']['slips'][-1]
 assert finance.fetch(slip['image'])[8:12]==b'WEBP'
 finance.send('verify',dict(ref=slip['id'],matched=True,reference='FILES-01',account=slip['account'],provider=1,amount=5500))
 assert p.state()['model']['bookings'][0]['riders'][0]['paid']==5500
 node("""const env=process.env;(async()=>{
 const c=await require('mysql2/promise').createConnection({socketPath:env.DB_SOCKET,port:+env.DB_PORT||3306,host:'127.0.0.1',user:env.DB_USER,password:env.DB_PASSWORD,database:env.DB_NAME})
 try{
 const [rows]=await c.query('SELECT ciphertext,iv,auth_tag FROM evgo_files')
 const assert=require('node:assert/strict')
 assert.equal(rows.length,8)
 assert.equal(new Set(rows.map(x=>x.iv.toString('hex'))).size,rows.length)
 for(const r of rows){assert.equal(r.auth_tag.length,16);assert(!r.ciphertext.includes('WEBP'))}
 for(const table of ['drivers','cars','slips']){
 const [[r]]=await c.query("SELECT COUNT(*) n FROM evgo_"+table+" WHERE details LIKE '%data:image%'")
 assert.equal(r.n,0)
 }
 const [[legacy]]=await c.query('SELECT COUNT(*) n FROM evgo_proofs')
 assert.equal(legacy.n,0)
 }finally{await c.end()}
 })()""")
 print('Passed encrypted payment, rejection, resubmission, review and storage checks')
with workspace() as env:
 env['PORT']=str(port)
 server=subprocess.Popen(['node','server.js'],env=env,stdout=subprocess.PIPE)
 try:
  assert server.stdout.readline().strip()==b'EV GO ready'
  test()
 finally:
  server.terminate();server.wait()
 for key in ['',secrets.token_hex(32)]:
  res=subprocess.run(['node','server.js'],env={**env,'EVGO_FILE_KEY':key},capture_output=True,timeout=12)
  assert res.returncode and b'EVGO_FILE_KEY' in res.stderr
 print('Passed missing and incorrect key startup checks')
