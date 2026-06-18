import Database from 'better-sqlite3'; import { init } from './schema.js';
export class Repository{
 constructor(path){ this.db=new Database(path); init(this.db); }
 userByMaxId(id){ return this.db.prepare('SELECT * FROM users WHERE max_user_id=?').get(id); }
 ensureUser(maxUser){ const id=Number(maxUser?.user_id || maxUser?.id); const name=[maxUser?.first_name,maxUser?.last_name].filter(Boolean).join(' ') || maxUser?.name || maxUser?.username || 'Пользователь'; let u=this.userByMaxId(id); if(!u){ this.db.prepare('INSERT INTO users(max_user_id,name) VALUES(?,?)').run(id,name); u=this.userByMaxId(id); this.db.prepare('INSERT OR IGNORE INTO user_settings(user_id) VALUES(?)').run(u.id); } return u; }
 isBanned(maxUserId){ return !!this.db.prepare('SELECT 1 FROM banned_users WHERE max_user_id=?').get(maxUserId); }
 activeShift(userId){ return this.db.prepare("SELECT * FROM shifts WHERE user_id=? AND status='active' ORDER BY id DESC LIMIT 1").get(userId); }
 startShift(userId,target=0){ const today=new Date().toISOString().slice(0,10); this.db.prepare("INSERT INTO shifts(user_id,start_time,shift_target,work_date) VALUES(?,datetime('now'),?,?)").run(userId,target,today); return this.activeShift(userId); }
 closeShift(userId){ this.db.prepare("UPDATE shifts SET status='closed', end_time=datetime('now') WHERE user_id=? AND status='active'").run(userId); }
 addCar(shiftId,car){ let row=this.db.prepare('SELECT * FROM cars WHERE shift_id=? AND car_number=?').get(shiftId,car); if(!row){ this.db.prepare('INSERT INTO cars(shift_id,car_number) VALUES(?,?)').run(shiftId,car); row=this.db.prepare('SELECT * FROM cars WHERE shift_id=? AND car_number=?').get(shiftId,car); } return row; }
 addService(carId,svc,price,qty=1){ this.db.prepare('INSERT INTO car_services(car_id,service_id,service_name,price,quantity) VALUES(?,?,?,?,?)').run(carId,svc.id,svc.name,price,qty); this.db.prepare('UPDATE cars SET total_amount=(SELECT COALESCE(SUM(price*quantity),0) FROM car_services WHERE car_id=?) WHERE id=?').run(carId,carId); }
 shiftSummary(shiftId){ const s=this.db.prepare('SELECT COUNT(*) cars, COALESCE(SUM(total_amount),0) total FROM cars WHERE shift_id=?').get(shiftId); const services=this.db.prepare('SELECT service_name, SUM(quantity) qty, SUM(price*quantity) total FROM car_services cs JOIN cars c ON c.id=cs.car_id WHERE c.shift_id=? GROUP BY service_name ORDER BY total DESC').all(shiftId); return { ...s, services }; }
 settings(userId){ return this.db.prepare('SELECT * FROM user_settings WHERE user_id=?').get(userId) || {}; }
 setState(maxUserId,state,data={}){ this.db.prepare("INSERT INTO sessions(max_user_id,state,data,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(max_user_id) DO UPDATE SET state=excluded.state,data=excluded.data,updated_at=CURRENT_TIMESTAMP").run(maxUserId,state,JSON.stringify(data)); }
 getState(maxUserId){ const r=this.db.prepare('SELECT * FROM sessions WHERE max_user_id=?').get(maxUserId); return r?{state:r.state,data:JSON.parse(r.data||'{}')}:{state:'',data:{}}; }
 clearState(maxUserId){ this.setState(maxUserId,'',{}); }
}
