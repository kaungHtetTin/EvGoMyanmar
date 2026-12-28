"""Integration tests require a local, disposable MySQL server and permission to create test schemas."""
import os
import secrets
import subprocess
from contextlib import contextmanager

@contextmanager
def workspace():
    env = dict(os.environ, DB_NAME='evgo_test_'+secrets.token_hex(8), HOST='127.0.0.1',
               EVGO_PUSH_PUBLIC='',EVGO_PUSH_PRIVATE='',EVGO_PUSH_CONTACT='',EVGO_FILE_KEY=secrets.token_hex(32),NODE_ENV='test',EVGO_PUBLIC_TRACKING='1', EVGO_ADMIN_EMAIL='admin@example.test',EVGO_ADMIN_PHONE='09999000123',EVGO_ADMIN_PASSWORD='test-admin-password',EVGO_SEED='demo', DB_HOST='127.0.0.1')
    def manage(verb):
        cmd = """const db=require('mysql2/promise');
        const env=process.env;
        (async()=>{
          const conn=await db.createConnection({host:'127.0.0.1',port:+env.DB_PORT||3306,
            user:env.DB_USER,password:env.DB_PASSWORD,socketPath:env.DB_SOCKET})
          try {
            if(!/^evgo_test_[a-f0-9]{16}$/.test(env.DB_NAME))throw Error('Invalid test schema')
            await conn.query(process.argv[1]+' DATABASE ??',[env.DB_NAME])
          }finally{await conn.end()}
        })()"""
        subprocess.run(['node','-e',cmd,verb],env=env,check=True)
    manage('CREATE')
    try:
        yield env
    finally:
        manage('DROP')
