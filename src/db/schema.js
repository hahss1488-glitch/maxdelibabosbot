export function init(db){
 db.pragma('journal_mode = WAL'); db.pragma('foreign_keys = ON');
 db.exec(`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,max_user_id INTEGER UNIQUE NOT NULL,name TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS sessions(max_user_id INTEGER PRIMARY KEY,state TEXT DEFAULT '',data TEXT DEFAULT '{}',updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS user_settings(user_id INTEGER PRIMARY KEY,daily_goal INTEGER DEFAULT 0,decade_goal INTEGER DEFAULT 0,price_mode TEXT DEFAULT 'day',is_blocked INTEGER DEFAULT 0,include_in_leaderboard INTEGER DEFAULT 1,subscription_expires_at TEXT DEFAULT '',shift_goal INTEGER DEFAULT 0,goal_enabled INTEGER DEFAULT 0,work_anchor_date TEXT DEFAULT '',FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS banned_users(id INTEGER PRIMARY KEY AUTOINCREMENT,max_user_id INTEGER UNIQUE NOT NULL,name TEXT NOT NULL,banned_at TEXT DEFAULT CURRENT_TIMESTAMP,reason TEXT DEFAULT '');
 CREATE TABLE IF NOT EXISTS shifts(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL,start_time TEXT NOT NULL,end_time TEXT,status TEXT DEFAULT 'active',shift_target INTEGER DEFAULT 0,work_date TEXT DEFAULT '',FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS cars(id INTEGER PRIMARY KEY AUTOINCREMENT,shift_id INTEGER NOT NULL,car_number TEXT NOT NULL,total_amount INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(shift_id) REFERENCES shifts(id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS car_services(id INTEGER PRIMARY KEY AUTOINCREMENT,car_id INTEGER NOT NULL,service_id INTEGER NOT NULL,service_name TEXT NOT NULL,price INTEGER NOT NULL,quantity INTEGER DEFAULT 1,created_at TEXT DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(car_id) REFERENCES cars(id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS app_content(key TEXT PRIMARY KEY,value TEXT DEFAULT '');
 CREATE TABLE IF NOT EXISTS user_calendar_overrides(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL,day TEXT NOT NULL,day_type TEXT NOT NULL,UNIQUE(user_id,day),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS user_combos(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL,name TEXT NOT NULL,alias TEXT DEFAULT '',service_ids TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);`);
 ensureColumns(db);
 migrateTelegramColumns(db);
}
function migrateTelegramColumns(db){
 const cols=db.prepare('PRAGMA table_info(users)').all().map(r=>r.name); if(cols.includes('telegram_id')&&!cols.includes('max_user_id')) db.exec('ALTER TABLE users RENAME COLUMN telegram_id TO max_user_id');
 const bcols=db.prepare('PRAGMA table_info(banned_users)').all().map(r=>r.name); if(bcols.includes('telegram_id')&&!bcols.includes('max_user_id')) db.exec('ALTER TABLE banned_users RENAME COLUMN telegram_id TO max_user_id');
}

function ensureColumns(db){
 const cols=db.prepare('PRAGMA table_info(user_settings)').all().map(r=>r.name);
 const add=(name,ddl)=>{ if(!cols.includes(name)) db.exec(`ALTER TABLE user_settings ADD COLUMN ${ddl}`); };
 add('shift_goal','shift_goal INTEGER DEFAULT 0');
 add('goal_enabled','goal_enabled INTEGER DEFAULT 0');
 add('work_anchor_date',"work_anchor_date TEXT DEFAULT ''");
}
