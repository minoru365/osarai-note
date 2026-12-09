"""家庭内習慣ボードの保存・操作。標準ライブラリのみ。"""
import datetime
import hashlib
import hmac
import re
import secrets
import sqlite3
import time
from contextlib import closing
from threading import Lock

AVATARS = ('bird', 'panda', 'dino', 'octopus', 'shrimp')


def registered(db, child_id):
    return db.execute('SELECT 1 FROM profile WHERE animal=?',(child_id,)).fetchone() is not None


class Problem(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


class Board:
    def __init__(self, path, publish=None):
        self.path = path
        self.lock = Lock()
        self.pending = {}
        self.registration_code = f'{secrets.randbelow(10**12):012d}'
        self.expires = time.monotonic() + 900
        # The host launcher reads this single-use secret from a file only the Windows user can read.
        self.publish = publish or (lambda secret: None)
        self.rotate_launch()
        with closing(sqlite3.connect(path)) as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS device (token TEXT PRIMARY KEY, role TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS plan (id INTEGER PRIMARY KEY, animal TEXT, title TEXT,
                    weekday INTEGER, start TEXT, focus INTEGER, rest INTEGER);
                CREATE TABLE IF NOT EXISTS progress (date TEXT, id INTEGER, mode TEXT,
                    until INTEGER, sequence INTEGER, PRIMARY KEY(date,id));
                CREATE TABLE IF NOT EXISTS slot (id INTEGER PRIMARY KEY, end TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS archived (id INTEGER PRIMARY KEY);
                CREATE TABLE IF NOT EXISTS profile (animal TEXT PRIMARY KEY, nickname TEXT, color TEXT);
                CREATE TABLE IF NOT EXISTS child_icon (animal TEXT PRIMARY KEY, avatar TEXT NOT NULL);
                INSERT OR IGNORE INTO profile SELECT DISTINCT animal,'','orange' FROM plan;
                CREATE TABLE IF NOT EXISTS review_notice (id INTEGER PRIMARY KEY CHECK(id=1), serial INTEGER, sender TEXT, animal TEXT);
                CREATE VIEW IF NOT EXISTS live_plan AS SELECT * FROM plan WHERE id NOT IN (SELECT id FROM archived);
                CREATE TABLE IF NOT EXISTS config (id INTEGER PRIMARY KEY, version INTEGER);
                INSERT OR IGNORE INTO config VALUES(1,0);
            """)

    def pair(self, code):
        with self.lock:
            if (not self.registration_code or time.monotonic() >= self.expires
                    or not code.isascii() or not hmac.compare_digest(self.registration_code, code)):
                raise Problem(403, '登録コードを確認してください。')
            token = secrets.token_urlsafe(32)
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute('INSERT INTO device VALUES(?,?)', (digest(token), 'parent'))
            self.registration_code = ''
            return token

    def rotate_launch(self):
        # Publish first so memory never holds a secret the launcher cannot read.
        secret = secrets.token_urlsafe(32)
        self.publish(secret)
        self.launch_secret = secret

    def launch_pair(self, secret, token=''):
        """Consume the host secret. A parent token already in the browser is kept."""
        with self.lock:
            if (not isinstance(secret, str) or not secret.isascii()
                    or not hmac.compare_digest(self.launch_secret, secret)):
                raise Problem(403, '予定ボードのPCで開き直してください。')
            try:
                self.rotate_launch()
            except OSError:
                self.launch_secret = secrets.token_urlsafe(32)  # unpublished: the used secret is dead
                raise Problem(503, '予定ボードのPCで開き直してください。')
            with closing(sqlite3.connect(self.path)) as db, db:
                device = db.execute('SELECT role FROM device WHERE token=?', (digest(token),)).fetchone()
                if device and device[0] == 'parent':
                    return token
                token = secrets.token_urlsafe(32)
                db.execute('INSERT INTO device VALUES(?,?)', (digest(token), 'parent'))
            return token

    def issue_code(self, token):
        with self.lock, closing(sqlite3.connect(self.path)) as db:
            device = db.execute('SELECT role FROM device WHERE token=?', (digest(token),)).fetchone()
            if not device:
                raise Problem(401, 'この端末を登録してください。')
            if device[0] != 'parent':
                raise Problem(403, 'この端末では登録コードを出せません。')
            self.registration_code = f'{secrets.randbelow(10**12):012d}'
            self.expires = time.monotonic() + 900
            return dict(code=self.registration_code)

    def qr_pair(self, operation, data, token):
        # Serialise approval, cancellation, expiry and device activation.
        with self.lock, closing(sqlite3.connect(self.path)) as db, db:
            now = time.monotonic()
            self.pending = {key:r for key,r in self.pending.items() if r['expires'] > now}
            if operation == 'qr-start':
                kind = data.get('kind')
                if kind not in ('tv','pc','tablet'):
                    raise Problem(400,'端末を選んでください。')
                if len(self.pending) >= 64:
                    raise Problem(429,'少し待ってからやり直してください。')
                key, secret = secrets.token_urlsafe(24), secrets.token_urlsafe(32)
                number = f'{secrets.randbelow(10000):04d}'
                self.pending[key] = dict(kind=kind, number=number, proof=digest(secret),
                                         expires=now+300, approved=False)
                return dict(id=key, secret=secret, number=number)

            key = data.get('id')
            request = self.pending.get(key) if isinstance(key,str) else None
            if not request:
                raise Problem(410,'登録の有効期限が切れました。端末に新しいQRを表示してください。')
            if operation in ('qr-info','qr-approve'):
                device = db.execute('SELECT role FROM device WHERE token=?',(digest(token),)).fetchone()
                if not device:
                    raise Problem(401,'登録済みのスマホで開いてください。')
                if device[0] != 'parent':
                    raise Problem(403,'編集用に登録した端末で許可してください。')
                if operation == 'qr-approve':
                    request['approved'] = True
                return dict(kind=request['kind'],number=request['number'])

            secret = data.get('secret')
            if not isinstance(secret,str) or not hmac.compare_digest(digest(secret), request['proof']):
                raise Problem(403,'QRを表示した端末でやり直してください。')
            if operation == 'qr-cancel':
                del self.pending[data['id']]
                return {}
            if request['approved']:
                role = 'tv' if request['kind'] == 'tv' else 'parent'
                db.execute('INSERT OR IGNORE INTO device VALUES(?,?)',(request['proof'],role))
            return dict(ready=request['approved'])

    def call(self, token, operation, data):
        with closing(sqlite3.connect(self.path)) as db, db:
            db.row_factory = sqlite3.Row
            db.execute('BEGIN' if operation == 'view' else 'BEGIN IMMEDIATE')
            device = db.execute('SELECT role FROM device WHERE token=?', (digest(token),)).fetchone()
            if not device:
                raise Problem(401, 'この端末を登録してください。')
            role = device['role']
            today = datetime.date.today()
            date = today.isoformat()
            weekday = today.weekday()
            version = db.execute('SELECT version FROM config').fetchone()[0]
            if operation == 'review':
                if not registered(db, data.get('animal')):
                    raise Problem(400, 'こどもを選んでください。')
                self.notice(db, token, data['animal'])
                return {}
            if operation in ('save', 'copy', 'archive', 'profile', 'register'):
                if version != data.get('version'):
                    raise Problem(409, '予定が更新されました。最新の予定を確認してください。')
                if operation in ('profile','register'):
                    nickname, color, animal = (data.get(k) for k in ('nickname','color','animal'))
                    if operation == 'register':
                        animal = secrets.token_hex(16)
                    elif not registered(db, animal):
                        raise Problem(400, 'こどもを選んでください。')
                    avatar = data.get('avatar')
                    if (avatar is not None or operation == 'register') and avatar not in AVATARS:
                        raise Problem(400, 'アイコンを選んでください。')
                    if not isinstance(nickname,str) or not 1 <= len(nickname.strip()) <= 16 or color not in ('orange','mint','blue','pink'):
                        raise Problem(400, 'よび名と色を確認してください。')
                    db.execute('INSERT OR REPLACE INTO profile VALUES(?,?,?)', (animal,nickname.strip(),color))
                    db.execute('UPDATE config SET version=version+1')
                    if avatar:
                        db.execute('INSERT OR REPLACE INTO child_icon VALUES(?,?)',(animal,avatar))
                    return {'animal':animal}
                elif operation == 'copy':
                    self.copy_days(db, data)
                elif operation == 'archive':
                    removed = db.execute('INSERT INTO archived SELECT id FROM live_plan WHERE id=?', (data.get('id'),))
                    if removed.rowcount != 1:
                        raise Problem(409, '予定を選び直してください。')
                    db.execute('UPDATE config SET version=version+1')
                else:
                    self.save(db, data)
                    self.notice(db, token, data['animal'])
            elif operation == 'act':
                self.act(db, data, date, weekday)
            elif operation == 'view':
                rows = db.execute("""
                    SELECT p.*,slot.end, COALESCE(g.mode,'ready') mode, COALESCE(g.until,0) until,
                           COALESCE(g.sequence,0) sequence
                    FROM live_plan p LEFT JOIN slot USING(id) LEFT JOIN progress g ON p.id=g.id AND g.date=?
                    WHERE p.weekday=? ORDER BY p.start,p.id
                """, (date, weekday))
                result = dict(role=role, version=version, date=date, weekday=weekday,
                              now=int(time.time()), midnight=int(datetime.datetime.combine(today, datetime.time()).timestamp()),
                              rows=[dict(row) for row in rows])
                result['stickers'] = dict(db.execute("""
                    SELECT animal,count(*) FROM progress JOIN plan USING(id)
                    WHERE mode='done' GROUP BY animal
                """))
                result['profiles'] = {r['animal']: dict(r) for r in db.execute('SELECT profile.*,child_icon.avatar FROM profile LEFT JOIN child_icon USING(animal) ORDER BY profile.rowid')}
                notice = db.execute('SELECT serial,animal FROM review_notice WHERE sender<>?', (digest(token),)).fetchone()
                result['notice'] = dict(notice) if notice else None
                result['plan'] = [dict(row) for row in db.execute('SELECT live_plan.*,slot.end FROM live_plan LEFT JOIN slot USING(id) ORDER BY weekday,start,id')]
                return result
            else:
                raise Problem(404, '操作が見つかりません。')
            return {}

    @staticmethod
    def notice(db, token, animal):
        db.execute('''INSERT INTO review_notice VALUES(1,1,?,?) ON CONFLICT(id)
                      DO UPDATE SET serial=serial+1,sender=excluded.sender,animal=excluded.animal''',
                   (digest(token), animal))

    @staticmethod
    def save(db, data):
        animal, title, start = (data.get(key) for key in ('animal', 'title', 'start'))
        days, focus, rest = (data.get(key) for key in ('days', 'focus', 'rest'))
        end = data.get('end')
        if (not registered(db, animal) or not isinstance(title, str) or not 1 <= len(title.strip()) <= 48
                or not isinstance(start, str) or not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d', start)
                or (end is not None and (not isinstance(end, str) or end != '24:00' and not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d', end) or end <= start))
                or not isinstance(days, list) or not 1 <= len(days) <= 7
                or any(type(d) != int or not 0 <= d < 7 for d in days)
                or any(type(n) != int or not 1 <= n <= 120 for n in (focus, rest))):
            raise Problem(400, '予定の曜日・内容・時間を確認してください。')
        ids = []
        if data.get('id') is not None:
            row = db.execute('SELECT * FROM live_plan WHERE id=?', (data['id'],)).fetchone()
            if not row or row['animal'] != animal or days != [row['weekday']]:
                raise Problem(400, '編集する予定を選び直してください。')
            db.execute('UPDATE plan SET title=?,start=?,focus=?,rest=? WHERE id=?',
                       (title.strip(), start, focus, rest, row['id']))
            ids.append(row['id'])
        else:
            for day in sorted(set(days)):
                ids.append(db.execute('INSERT INTO plan(animal,title,weekday,start,focus,rest) VALUES(?,?,?,?,?,?)',
                                      (animal, title.strip(), day, start, focus, rest)).lastrowid)
        if end:
            db.executemany('INSERT OR REPLACE INTO slot VALUES(?,?)', [(key,end) for key in ids])
        elif 'end' in data:
            db.executemany('DELETE FROM slot WHERE id=?', [(key,) for key in ids])
        db.execute('UPDATE config SET version=version+1')

    @staticmethod
    def copy_days(db, data):
        source, days, animal = (data.get(key) for key in ('source','days','animal'))
        if (not registered(db, animal) or type(source) != int or not 0 <= source <= 6
                or not isinstance(days,list) or not 1 <= len(days) <= 7
                or any(type(d) != int or not 0 <= d <= 6 for d in days)):
            raise Problem(400, 'コピーする曜日を選んでください。')
        rows = db.execute('SELECT live_plan.*,slot.end FROM live_plan LEFT JOIN slot USING(id) WHERE animal=? AND weekday=?',
                          (animal,source)).fetchall()
        for day in set(days) - {source}:
            existing = list(db.execute('SELECT * FROM live_plan WHERE weekday=? AND animal=? ORDER BY id', (day, animal)))
            for row in rows:
                match = next((item for item in existing if item['title'] == row['title'] and item['start'] == row['start']), None)
                if match is not None:
                    existing.remove(match)
                    if data.get('replace') is not True:
                        continue
                    key = match['id']
                    db.execute('UPDATE plan SET focus=?,rest=? WHERE id=?', (row['focus'],row['rest'],key))
                else:
                    key = db.execute('INSERT INTO plan(animal,title,weekday,start,focus,rest) VALUES(?,?,?,?,?,?)',
                                     (animal,row['title'],day,row['start'],row['focus'],row['rest'])).lastrowid
                if row['end']:
                    db.execute('INSERT OR REPLACE INTO slot VALUES(?,?)',(key,row['end']))
                else:
                    db.execute('DELETE FROM slot WHERE id=?',(key,))
            if data.get('replace') is True:
                db.executemany('INSERT INTO archived VALUES(?)', [(item['id'],) for item in existing])
        db.execute('UPDATE config SET version=version+1')

    @staticmethod
    def act(db, data, date, weekday):
        if data.get('date') != date:
            raise Problem(409, '日付が変わりました。今日の予定を確認してください。')
        task = db.execute('SELECT * FROM live_plan WHERE id=? AND weekday=?', (data.get('id'), weekday)).fetchone()
        mode = data.get('mode')
        if not task or mode not in ('focus', 'rest', 'done') or type(data.get('sequence')) != int:
            raise Problem(400, '今日の予定を選んでください。')
        row = db.execute('SELECT * FROM progress WHERE date=? AND id=?', (date, task['id'])).fetchone()
        current, sequence = (row['mode'], row['sequence']) if row else ('ready', 0)
        if current == mode and (mode == 'done' or sequence == data.get('sequence', -2) + 1):
            return
        if (current == 'done' or current == mode or sequence != data.get('sequence')
                or (current == 'ready' and mode == 'rest')):
            raise Problem(409, '最新のタイマーを確認してください。')
        active = db.execute("""
            SELECT 1 FROM progress JOIN live_plan USING(id)
            WHERE date=? AND animal=? AND mode IN ('focus','rest') AND id<>?
        """, (date, task['animal'], task['id'])).fetchone()
        if active and mode != 'done':
            raise Problem(409, '先に、進行中の予定を終えてください。')
        until = 0 if mode == 'done' else int(time.time()) + task[mode] * 60
        db.execute('INSERT OR REPLACE INTO progress VALUES(?,?,?,?,?)',
                   (date, task['id'], mode, until, sequence + 1))
