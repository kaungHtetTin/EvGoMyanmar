import json
from urllib import request,error
from http.cookiejar import CookieJar

class Client:
 def __init__(self,port,role):
  self.base='http://127.0.0.1:'+str(port)
  self.jar=CookieJar()
  self.opener=request.build_opener(request.HTTPCookieProcessor(self.jar))
  self.role=role
 def fetch(self,path,data=None,status=200,headers=None):
  req=request.Request(self.base+path,data=json.dumps(data).encode() if data!=None else None,
    headers={'Content-Type':'application/json',**(headers or {})})
  try: result=self.opener.open(req,timeout=8)
  except error.HTTPError as e:result=e
  with result:
   raw=result.read()
   assert result.status in (status if isinstance(status,tuple) else [status]),(path,result.status,raw[:150])
   return json.loads(raw) if raw and result.headers.get_content_type()=='application/json' else raw
 def auth(self,action,p=None,status=200):
  return self.fetch('/api/auth/'+action+'?role='+self.role,p,status)
 def state(self,body=None,status=200):
  return self.fetch('/api/state?role='+self.role,body,status)
 def send(self,a,p,status=200):
  rev=self.state()['revision']
  return self.state(dict(action=a,payload=p,revision=rev),status)
 def login(self,user,password='test-admin-password',status=200):
  return self.auth('login',dict(login=user,password=password),status)
 def signup(self,phone='09900000000',name='Min Thu',email='',status=200):
  return self.auth('signup',dict(phone=phone,name=name,email=email,password='test-passenger-password',agree=True),status)
 def activate(self,role,subject,email=''):
  data=self.auth('users')
  account=next(x for x in data['pending'] if x['kind']==role and x['subject']==subject)
  account.update(revision=data['revision'],password='temporary-password',email=email or account['email'])
  self.auth('activate',account)
  client=Client(int(self.base.split(':')[-1]),role)
  login=account['email'] or account['phone']
  assert client.login(login,'temporary-password')['temporary']
  client.state(status=401)
  client.auth('password',dict(current='temporary-password',password='permanent-password'))
  return client
 def attach(self,page):
  page.context.add_cookies([dict(name=x.name,value=x.value,url=self.base) for x in self.jar])

def fixtures(port):
 o=Client(port,'office')
 o.login('admin@example.test')
 p=Client(port,'passenger')
 p.signup()
 return {'office':o,'driver':o.activate('driver',1),'passenger':p}

def rider_form(page,office=False):
 if office:
  page.fill('#owner','Office buyer')
  page.fill('#bookPhone','09900000001')
 page.fill('#rname' if office else '#name','Min Thu')
 page.fill('#rphone' if office else '#phone','09900000000')
 page.fill('#pickup','Market Road, Yangon')
 page.fill('#drop','Central Road, Mandalay')
