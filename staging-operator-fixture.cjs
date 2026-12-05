const {execFileSync}=require('node:child_process');
const {randomBytes}=require('node:crypto');

const email='operator-'+randomBytes(8).toString('hex')+'@example.invalid';
const password=randomBytes(24).toString('hex');
function fixture(code){
  const source='from server import connect,hasher\nfrom datetime import datetime,timedelta,timezone\n'+
    'email='+JSON.stringify(email)+'\npassword='+JSON.stringify(password)+'\nwith connect() as db:\n'+
    code.trim().split('\n').map(line=>'    '+line).join('\n')+'\n';
  const args=['docker','exec','-i','anydoor_readiness-web-1','python','-'];
  if(process.platform==='win32')args.unshift('wsl','-d','Ubuntu','-u','root','--');
  return execFileSync(args.shift(),args,{encoding:'utf8',timeout:30000,input:
    source}).trim();
}
const saturday=fixture(`
today=datetime.now(timezone(timedelta(hours=3))).date()
sat=today+timedelta(days=7+(5-today.weekday())%7)
org=db.execute("INSERT INTO organizations(name) VALUES(%s) RETURNING id",(email,)).fetchone()["id"]
uid=db.execute("INSERT INTO members(org,email,password,role) VALUES(%s,%s,%s,'operator') RETURNING id",(org,email,hasher.hash(password))).fetchone()["id"]
db.execute("INSERT INTO paid_plans VALUES(%s,1,1,%s)",(org,sat+timedelta(days=1)))
db.execute("INSERT INTO licenses(org,name,member,expires,seats) VALUES(%s,'Test',%s,%s,1)",(org,uid,sat+timedelta(days=1)))
pid=db.execute("INSERT INTO presets(org,name,points) VALUES(%s,'Night route','[[25.28,51.53],[25.29,51.53]]') RETURNING id",(org,)).fetchone()["id"]
db.execute("INSERT INTO shifts(org,member,name,days,starts,ends,preset) VALUES(%s,%s,'Night shift',ARRAY[6],'23:59:58','00:00:04',%s)",(org,uid,pid))
db.execute("INSERT INTO members(org,email,password,role) VALUES(%s,%s,%s,'manager')",(org,"manager-"+email,hasher.hash(password)))
print(sat)
`);

function cleanup(){
    fixture(`
org=db.execute("SELECT id FROM organizations WHERE name=%s",(email,)).fetchone()["id"]
for table in ("audit","shifts","presets","licenses","members"):
    db.execute("DELETE FROM "+table+" WHERE org=%s",(org,))
db.execute("DELETE FROM organizations WHERE id=%s",(org,))
`);
}
module.exports={email,password,fixture,saturday,cleanup};
