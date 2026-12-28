"""Private durable MySQL delivery, read receipts, permissions and state changes."""
import subprocess,os,base64
from pathlib import Path
from contextlib import contextmanager
from accounts import fixtures,Client
from db import workspace
os.chdir(Path(__file__).resolve().parent.parent)
port=3121
@contextmanager
def server(env):
 proc=subprocess.Popen(['node','server.js'],env={**env,'PORT':str(port)},stdout=subprocess.PIPE)
 try:
  assert proc.stdout.readline().strip()==b'EV GO ready'
  yield
 finally:
  proc.terminate()
  proc.wait()
def feed(client,data=None,extra='',status=200):
 return client.fetch('/api/notifications?role='+client.role+extra,data,status)
def codes(client):
 return [x['code'] for x in feed(client)['items']]
def post(office,text,audience='Drivers'):
 old=office.state()['model']['announcements']
 office.send('post',{'changes':{'announcements':[dict(to=audience,text=text),*old]}})
def test(env):
 with server(env):
  users=fixtures(port)
  o,d,p=users['office'],users['driver'],users['passenger']
  other=Client(port,'passenger')
  feed(other,status=401)
  other.signup('09999990009')
  second=o.activate('driver',2)
  clerk=o.activate('office',2)
  finance=o.activate('office',3)
  new=Client(port,'driver')
  new.signup('09977774444','My Driver')
  assert codes(o)==codes(new)==['driverPending']
  assert not codes(finance) and not codes(clerk)
  assert not codes(p) and not codes(d)
  drivers=o.state()['model']['drivers']
  # Legacy pending driver login for the approval route.
  legacy=o.activate('driver',10)
  drivers[9]['status']='Approved'
  o.send('approve',{'ref':10,'changes':dict(drivers=drivers)})
  assert codes(legacy)==['driverApproved'] and codes(o)[0]=='driverApproved'
  assert not codes(second)
  row=dict(seat='B1',name='Test',phone='09900000000',pickup='A',drop='B')
  payload=dict(trip=902,phone=row['phone'],riders=[row],parcels=0,total=50000)
  rev=p.state()['revision']
  bid=p.send('book',payload)['result']
  p.state(dict(revision=rev,action='book',payload=payload),409)
  assert codes(p)==codes(d)==codes(clerk)==['requested']
  assert not codes(other) and not codes(second) and not codes(finance)
  alert=feed(p)['items'][0]
  feed(other,dict(read=alert['id']))
  assert feed(p)['unread']==1
  assert feed(o)['unread']==3
  clerk.send('accept',dict(ref=bid))
  clerk.send('accept',dict(ref=bid),422)
  seen=feed(p,dict(through=alert['id']))
  assert seen['unread']==1 and seen['items'][0]['code']=='confirmed'
  rev=p.state()['revision']
  same=Client(port,'passenger')
  same.login('09900000000','test-passenger-password')
  feed(same,dict(read=seen['items'][0]['id']))
  side=p.fetch('/api/state?role=passenger&since='+str(rev)+'&inbox='+str(seen['version']))
  assert side['inboxOnly'] and side['inbox']['unread']==0 and p.state()['revision']==rev
  assert feed(clerk)['unread']==2
  print('Verified private delivery, driver approval, atomic writes and read status across devices')
  proof='data:image/png;base64,'+base64.b64encode(Path('assets/leaflet/images/marker-icon.png').read_bytes()).decode()
  p.send('transfer',dict(booking=bid,amount=5000,provider=1,proof=proof))
  first=feed(finance)['items'][0]
  assert first['code']=='transferPending' and first['details']['amount']==5000
  finance.send('retrySlip',dict(ref=first['details']['slip']))
  assert codes(p)[0]=='transferRe-upload'
  p.send('transfer',dict(booking=bid,amount=5000,provider=1,proof=proof))
  finance.send('verify',dict(ref=feed(finance)['items'][0]['details']['slip'],matched=True,reference='NOTIFY-01',account='09000000300',provider=1,amount=5000))
  assert codes(p)[0]==codes(d)[0]=='transferVerified'
  msg=dict(trip=902,booking=bid,seat='B1',amount=45000)
  for a,code in [('goPick','pickupStarted'),('arrive','arrived'),('board','boarded'),('lock','cashReceived'),('start','onRoad'),('dropYes','dropped'),('finishYes','tripCompleted')]:
   d.send(a,msg)
   assert codes(d)[0]==codes(p)[0]==codes(o)[0]==code
  assert 'cashReceived' not in codes(clerk) and 'boarded' not in codes(finance)
  o.send('settleYes',dict(ids=[902],net=0,advanceIds=[]))
  assert codes(d)[0]==codes(finance)[0]=='settled'
  assert 'settled' not in codes(p) and 'settled' not in codes(clerk)
  assert not codes(second) and not codes(other)
  batch=feed(d)['items'][0]['details']['batch']
  o.send('reopenYes',dict(ref=batch,reason='Reconcile'))
  assert codes(d)[0]==codes(finance)[0]=='reopened'
  print('Passed payment, pickup, cash, drop-off, settlement and reopening checks')
  before=feed(p)
  roles=o.state()['model']['roles']
  roles[2]['access']=['overview']
  o.send('saveRole',dict(changes=dict(roles=roles)))
  assert not feed(finance)['items']
  for i in range(31):post(o,'Message '+str(i))
  latest=feed(d)
  assert latest['more'] and latest['items'][0]['details']['text']=='Message 30'
  older=feed(d,extra='&before='+str(latest['items'][-1]['id']))
  assert older['items'][0]['details']['text']=='Message 0'
  assert feed(p)==before
  assert feed(d,dict(through=latest['items'][0]['id']))['unread']==0
 with server(env):
  assert feed(p)==before and feed(d)['unread']==0
  assert codes(d)[0]=='announcement'
  print('Passed permission changes, targeted announcements, pagination and restart')
with workspace() as env:test(env)
