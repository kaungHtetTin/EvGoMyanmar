from db import workspace
from accounts import Client
import subprocess,os
from pathlib import Path
os.chdir(Path(__file__).resolve().parent.parent)
def test():
 o=Client(3116,'office')
 o.state(status=401)
 o.login('admin@example.test','incorrect-password',401)
 assert o.login('09999000123')['subject']==1
 o.auth('signup',{},403)
 a=o.activate('office',2)
 b=o.activate('office',3)
 assert a.state()['model']['actor']==2
 assert not a.state()['model']['roles'][0]['id']==1
 assert not a.state()['model']['logs']
 a.auth('users',status=403)
 a.send('saveRole',{},403)
 b.send('saveStaff',{},403)
 b.send('accept',dict(ref=100),403)
 a.fetch('/api/proofs/1',status=403)
 assert a.fetch('/api/state?role=office&user=1')['model']['actor']==2
 a.fetch('/api/state?role=driver',status=401)
 print('Office sessions and read/write permissions passed')
 p=Client(3116,'passenger')
 p.signup(email='min@example.test')
 assert p.state()['model']['bookings']==[]
 p.signup(email='new@example.test',status=409)
 p.auth('logout',{})
 p.state(status=401)
 assert p.login('MIN@example.test','test-passenger-password')['phone']=='09900000000'
 p2=Client(3116,'passenger')
 p2.login('+959900000000','test-passenger-password')
 p.auth('password',dict(current='test-passenger-password',password='changed-login-password'))
 p2.state(status=401)
 p.login('min@example.test','test-passenger-password',401)
 account=p.auth('me')
 assert account['email']=='min@example.test'
 o.auth('toggle',dict(revision=o.state()['revision'],id=account['id'],enabled=False))
 p.state(status=401)
 p2.login('min@example.test','changed-login-password',401)
 o.auth('toggle',dict(revision=o.state()['revision'],id=account['id'],enabled=True))
 p.state(status=401)
 p.login('min@example.test','changed-login-password')
 o.auth('reset',dict(revision=o.state()['revision'],id=account['id'],password='new-temp-password'),422)
 o.auth('reset',dict(revision=o.state()['revision'],id=account['id'],password='new-temp-password',verification='in-person'))
 p.state(status=401)
 assert p.login('min@example.test','new-temp-password')['temporary']
 p.state(status=401)
 p.auth('password',dict(current='new-temp-password',password='new-real-password'))
 p.state()
 p.auth('profile',dict(current='new-real-password',phone='09910000331',email='min2@example.test',name='Min Thu 2'))
 p.auth('logout',{})
 p.login('min@example.test','new-real-password',401)
 p.login('min2@example.test','new-real-password')
 assert p.auth('me')['name']=='Min Thu 2'
 print('Phone, email, duplicate handling, password change, disable, reset and revocation passed')
 d=Client(3116,'driver')
 d.signup('09912341234','Test Driver','d@example.test')
 assert d.state()['model']['driver']['status']=='Pending'
 d.send('submit',{},422)
 drivers=o.state()['model']['drivers']
 assert drivers[-1]['phone']=='09912341234'
 d.auth('logout',{})
 d.login('d@example.test','test-passenger-password')
 print('Driver registration and approval gate passed')
 roles=o.state()['model']['roles']
 roles[1]['access']=['trips']
 o.send('saveRole',dict(changes=dict(roles=roles)))
 assert a.state()['model']['roles'][0]['access']==['trips']
 a.send('accept',dict(ref=100),403)
 a.fetch('/api/location?role=office&user=1&trip=902',status=410)
 staff=o.state()['model']['staff']
 staff[1]['active']=False
 o.send('saveStaff',dict(changes=dict(staff=staff)))
 a.state(status=401)
 print('Live role updates and staff deactivation passed')
with workspace() as env:
 child=subprocess.Popen(['node','server.js'],env={**env,'PORT':'3116'},stdout=subprocess.PIPE)
 try:
  assert child.stdout.readline().strip()==b'EV GO ready'
  test()
 finally:
  child.terminate();child.wait()
