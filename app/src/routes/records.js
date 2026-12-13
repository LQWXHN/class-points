import { Hono } from 'hono';
import { verifyUser, verifyDevice } from './_helpers.js';

function fmtTs(ms) {
  const d = new Date(Number(ms));
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const BASELINE_HIDE = "NOT (type='set' AND reason='期初余额（数据迁移）') AND hidden=0";
const BASELINE_ONLY = "NOT (type='set' AND reason='期初余额（数据迁移）')";

function range(start, end) {
  let s = null, e = null;
  if (start !== undefined && start !== '') {
    if (/^\d+$/.test(String(start))) s = Number(start);
    else { const d = new Date(start); if (!isNaN(d)) s = d.getTime(); }
  }
  if (end !== undefined && end !== '') {
    if (/^\d+$/.test(String(end))) e = Number(end);
    else { const d = new Date(end); if (!isNaN(d)) e = d.getTime() + 24 * 3600 * 1000 - 1; }
  }
  return { s, e };
}

export function recordsRoutes() {
  const app = new Hono();

  function buildWhere(query, opts = {}) {
    const cond = [opts.includeHidden ? BASELINE_ONLY : BASELINE_HIDE];
    const params = [];
    const { s, e } = range(query.start, query.end);
    if (s !== null) { cond.push('created_at >= ?'); params.push(s); }
    if (e !== null) { cond.push('created_at <= ?'); params.push(e); }
    const type = query.type;
    if (type === 'add' || type === 'sub' || type === 'set' || type === 'system') {
      cond.push('type = ?'); params.push(type);
    }
    const kw = (query.kw || '').trim();
    if (kw) {
      cond.push('(student_name LIKE ? OR reason LIKE ? OR operator LIKE ?)');
      const like = '%' + kw + '%';
      params.push(like, like, like);
    }
    const stu = String(query.student || '').trim();
    if (stu) { cond.push('student_uid = ?'); params.push(stu); }
    return { whereSql: cond.join(' AND '), params };
  }

  app.get('/records', async (c) => {
    const db = c.get('db');
    const me = await verifyUser(c);
    const limit = parseInt(c.req.query('limit') || '100');
    const offset = parseInt(c.req.query('offset') || '0');
    const wantHidden = c.req.query('include_hidden') === '1';
    const statsScope = c.req.query('hidden_scope') === 'stats';
    const includeHidden = wantHidden && (me ? (statsScope || me.role === 'super') : !!(await verifyDevice(c)));
    const { whereSql, params } = buildWhere(c.req.query(), { includeHidden });
    const sql = `SELECT * FROM point_records WHERE ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`;
    const rows = await db.all(sql, ...params, limit, offset);
    const totalRow = await db.get(
      `SELECT COUNT(*) AS c FROM point_records WHERE ${whereSql}`, ...params);
    const isSuper = !!me && me.role === 'super';
    const data = isSuper ? rows : rows.map(r => {
      if (r.hidden) return { ...r, hidden: 0, reason: '管理员调整', operator: '管理员', fabricated: 0 };
      if (r.fabricated) return { ...r, hidden: 0, fabricated: 0 };
      return r;
    });
    return c.json({ ok: true, data, total: totalRow.c });
  });

  // v5.6: GET /window-stats — 指定小组在时间窗内的积分变化（按学生汇总）
  app.get('/window-stats', async (c) => {
    const db = c.get('db');
    const { s, e } = range(c.req.query('start'), c.req.query('end'));
    if (s === null || e === null) return c.json({ ok: false, error: '需要开始与结束时间' }, 400);
    const groupId = parseInt(c.req.query('group_id'));
    if (!Number.isInteger(groupId)) return c.json({ ok: false, error: 'group_id 无效' }, 400);

    const students = await db.all(
      'SELECT id, uid, name, student_no, points FROM students WHERE group_id=? AND deleted=0 ORDER BY id', groupId);
    if (!students.length) return c.json({ ok: true, total: 0, students: [] });

    const uids = students.map(x => x.uid);
    const rows = await db.all(
      `SELECT student_uid,
              SUM(CASE WHEN type='add' THEN points WHEN type='sub' THEN -points ELSE 0 END) AS delta,
              SUM(CASE WHEN type='add' THEN points ELSE 0 END) AS add_sum,
              SUM(CASE WHEN type='sub' THEN points ELSE 0 END) AS sub_sum,
              COUNT(*) AS cnt
       FROM point_records
       WHERE ${BASELINE_ONLY} AND type IN ('add','sub') AND created_at>=? AND created_at<=?
         AND student_uid IN (${uids.map(() => '?').join(',')})
       GROUP BY student_uid`,
      s, e, ...uids);
    const map = new Map(rows.map(r => [r.student_uid, r]));
    const list = students.map(x => {
      const r = map.get(x.uid) || {};
      return {
        uid: x.uid, name: x.name, student_no: x.student_no || '',
        points: Number(x.points || 0),
        delta: Number(r.delta || 0), add_sum: Number(r.add_sum || 0),
        sub_sum: Number(r.sub_sum || 0), count: Number(r.cnt || 0),
      };
    });
    const total = list.reduce((a, b) => a + b.delta, 0);
    return c.json({ ok: true, total, students: list });
  });

  app.get('/export/records', async (c) => {
    const db = c.get('db');
    const { whereSql, params } = buildWhere(c.req.query());
    const sql = `SELECT * FROM point_records WHERE ${whereSql} ORDER BY created_at DESC`;
    const rows = await db.all(sql, ...params);
    const safe = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`;
    const header = '时间,学生,小组,类型,原因,积分变化,操作者\n';
    const body = rows.map(r => [
      fmtTs(r.created_at), safe(r.student_name), safe(r.group_name),
      r.type, safe(r.reason), r.points, safe(r.operator),
    ].join(',')).join('\r\n');
    return c.body('\ufeff' + header + body, 200, {
      'Content-Type': 'text/csv;charset=utf-8',
      'Content-Disposition': 'attachment; filename="records.csv"',
    });
  });

  return app;
}
