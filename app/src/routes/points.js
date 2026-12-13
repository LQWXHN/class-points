import { Hono } from 'hono';
import { uid, now, verifyUser, verifyDevice, writeSyncEvent } from './_helpers.js';

function deltaOf(rec) {
  if (!rec) return 0;
  const p = Number(rec.points || 0);
  if (rec.type === 'add') return p;
  if (rec.type === 'sub') return -p;
  return 0;
}

async function studentIdOf(db, rec) {
  if (rec.student_id != null) return rec.student_id;
  const r = await db.get('SELECT id FROM students WHERE uid=?', rec.student_uid);
  return r ? r.id : null;
}

export function pointsRoutes() {
  const app = new Hono();
  const ORIGIN = (c) => c.get('origin') || '';

  app.post('/points/batch', async (c) => {
    const me = await verifyUser(c);
    const dev = await verifyDevice(c);
    if (!me && !dev) return c.json({ ok: false, error: '未授权' }, 401);
    const db = c.get('db');
    const { operations } = await c.req.json().catch(() => ({}));
    if (!operations || !operations.length) return c.json({ ok: false, error: '无操作数据' }, 400);
    const operator = me ? me.username : 'device';
    const t = now();

    // 事务外预载：本次涉及的 students 与全量 groups
    const studentIds = [...new Set(operations.map(o => o.studentId).filter(x => x != null))];
    const studentMap = new Map();
    if (studentIds.length) {
      const rows = await db.all(
        `SELECT * FROM students WHERE id IN (${studentIds.map(() => '?').join(',')}) AND deleted=0`,
        ...studentIds);
      for (const s of rows) studentMap.set(s.id, s);
    }
    const groupMap = new Map();
    const groups = await db.all('SELECT id, name FROM groups WHERE deleted=0');
    for (const g of groups) groupMap.set(g.id, g.name);
    const pointsNow = new Map();

    await db.tx(async () => {
      for (const op of operations) {
        const student = studentMap.get(op.studentId);
        if (!student) continue;
        const groupName = groupMap.get(student.group_id) || '';
        // v4.4: 归一 type（subtract/minus → sub）；custom=1 时按 type 兜底符号
        let opType = String(op.type || 'add').toLowerCase();
        if (opType === 'subtract' || opType === 'minus') opType = 'sub';
        if (opType !== 'add' && opType !== 'sub') opType = 'add';
        let opPoints = parseInt(op.points) || 0;
        if (op.custom === 1) {
          // custom 必须非零整数，服务端按 type 定符号
          if (!op.reason || !String(op.reason).trim()) continue;
          if (opPoints === 0) continue;
          opPoints = Math.abs(opPoints);
          if (opType === 'sub') opPoints = -opPoints;
        }
        const base = pointsNow.has(student.id) ? pointsNow.get(student.id) : Number(student.points || 0);
        const newPoints = base + opPoints;
        pointsNow.set(student.id, newPoints);
        await db.run('UPDATE students SET points=?, updated_at=? WHERE id=?', newPoints, t, student.id);
        const studentSnap = {
          uid: student.uid, name: student.name, student_no: student.student_no,
          group_id: student.group_id, group_uid: student.group_uid,
          points: newPoints, avatar: student.avatar,
          created_at: student.created_at, updated_at: t, deleted: 0,
        };
        await writeSyncEvent(db, { tbl: 'students', row_uid: student.uid, op: 'upsert', snapshot: studentSnap, origin: ORIGIN(c) });

        const recUid = uid();
        const recSnap = {
          uid: recUid, student_id: student.id, student_uid: student.uid,
          student_name: student.name, group_name: groupName,
          type: opType, reason: op.reason || '', points: Math.abs(opPoints),
          operator, apply: 1, hidden: 0, created_at: t,
        };
        await db.run(
          `INSERT INTO point_records (uid, student_id, student_uid, student_name, group_name, type, reason, points, operator, apply, hidden, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          recUid, student.id, student.uid, student.name, groupName, recSnap.type, recSnap.reason, recSnap.points, operator, 1, 0, t);
        await writeSyncEvent(db, { tbl: 'point_records', row_uid: recUid, op: 'upsert', snapshot: recSnap, apply_delta: 1, origin: ORIGIN(c) });
      }
    });
    return c.json({ ok: true, count: operations.length });
  });

  app.post('/points/reset', async (c) => {
    const me = await verifyUser(c);
    if (!me) return c.json({ ok: false, error: '未授权' }, 401);
    const db = c.get('db');
    const t = now();
    // 事务外预载
    const students = await db.all('SELECT * FROM students WHERE deleted=0');
    const groupMap = new Map();
    const groups = await db.all('SELECT id, name FROM groups WHERE deleted=0');
    for (const g of groups) groupMap.set(g.id, g.name);

    await db.tx(async () => {
      for (const s of students) {
        await db.run('UPDATE students SET points=0, updated_at=? WHERE id=?', t, s.id);
        const studentSnap = {
          uid: s.uid, name: s.name, student_no: s.student_no,
          group_id: s.group_id, group_uid: s.group_uid, points: 0, avatar: s.avatar,
          created_at: s.created_at, updated_at: t, deleted: 0,
        };
        await writeSyncEvent(db, { tbl: 'students', row_uid: s.uid, op: 'upsert', snapshot: studentSnap, origin: ORIGIN(c) });

        const recUid = uid();
        const groupName = groupMap.get(s.group_id) || '';
        const recSnap = {
          uid: recUid, student_id: s.id, student_uid: s.uid, student_name: s.name,
          group_name: groupName, type: 'set', reason: '所有学生积分已重置为0', points: 0,
          operator: me.username, apply: 1, hidden: 0, created_at: t,
        };
        await db.run(
          `INSERT INTO point_records (uid, student_id, student_uid, student_name, group_name, type, reason, points, operator, apply, hidden, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          recUid, s.id, s.uid, s.name, groupName, 'set', '所有学生积分已重置为0', 0, me.username, 1, 0, t);
        await writeSyncEvent(db, { tbl: 'point_records', row_uid: recUid, op: 'upsert', snapshot: recSnap, apply_delta: 1, origin: ORIGIN(c) });
      }
    });
    return c.json({ ok: true });
  });

  // v5.2: POST /points/fabricate — 仅 super，拟造加减分
  app.post('/points/fabricate', async (c) => {
    const me = await verifyUser(c);
    if (!me || me.role !== 'super') return c.json({ ok: false, error: '需要超管权限' }, 403);
    const db = c.get('db');
    const body = await c.req.json().catch(() => ({}));
    const target = String(body.target || '');
    const id = String(body.id || '');
    const reason = String(body.reason || '').slice(0, 200);
    const points = parseInt(body.points) || 0;
    const time = Number(body.time) || now();
    const operator = String(body.operator || '').trim().slice(0, 30) || me.username;
    if (!target || !id || !reason || points === 0) {
      return c.json({ ok: false, error: '缺少必填参数' }, 400);
    }
    const type = points > 0 ? 'add' : 'sub';
    const absPoints = Math.abs(points);

    let students = [];
    if (target === 'student') {
      const s = await db.get('SELECT * FROM students WHERE uid=? AND deleted=0', id);
      if (!s) return c.json({ ok: false, error: '学生不存在' }, 404);
      students = [s];
    } else if (target === 'group') {
      students = await db.all('SELECT * FROM students WHERE group_uid=? AND deleted=0', id);
      if (!students.length) return c.json({ ok: false, error: '小组无成员' }, 404);
    } else {
      return c.json({ ok: false, error: 'target 必须是 student 或 group' }, 400);
    }

    const results = [];
    for (const s of students) {
      const groupNameRow = await db.get('SELECT name FROM groups WHERE uid=?', s.group_uid);
      const groupName = groupNameRow ? groupNameRow.name : '';
      const newPoints = Number(s.points || 0) + points;
      await db.run('UPDATE students SET points=?, updated_at=? WHERE id=?', newPoints, time, s.id);
      const studentSnap = {
        uid: s.uid, name: s.name, student_no: s.student_no,
        group_id: s.group_id, group_uid: s.group_uid,
        points: newPoints, avatar: s.avatar,
        created_at: s.created_at, updated_at: time, deleted: 0,
      };
      await writeSyncEvent(db, { tbl: 'students', row_uid: s.uid, op: 'upsert', snapshot: studentSnap, origin: ORIGIN(c) });

      const recUid = uid();
      const recSnap = {
        uid: recUid, student_id: s.id, student_uid: s.uid,
        student_name: s.name, group_name: groupName,
        type, reason, points: absPoints,
        operator, apply: 1, hidden: 0,
        created_at: time, fabricated: 1,
      };
      await db.run(
        `INSERT INTO point_records (uid, student_id, student_uid, student_name, group_name, type, reason, points, operator, apply, hidden, created_at, fabricated)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        recUid, s.id, s.uid, s.name, groupName, type, reason, absPoints,
        operator, 1, 0, time, 1);
      await writeSyncEvent(db, { tbl: 'point_records', row_uid: recUid, op: 'upsert', snapshot: recSnap, apply_delta: 1, origin: ORIGIN(c) });
      results.push({ student_uid: s.uid, student_name: s.name, new_points: newPoints });
    }
    return c.json({ ok: true, count: results.length, results });
  });

  // v5.6: PUT /points/fabricate/:uid — 仅 super，编辑拟造记录（同步修正学生积分）
  app.put('/points/fabricate/:uid', async (c) => {
    const me = await verifyUser(c);
    if (!me || me.role !== 'super') return c.json({ ok: false, error: '需要超管权限' }, 403);
    const db = c.get('db');
    const recUid = c.req.param('uid');
    const rec = await db.get('SELECT * FROM point_records WHERE uid=?', recUid);
    if (!rec) return c.json({ ok: false, error: '记录不存在' }, 404);
    if (!rec.fabricated) return c.json({ ok: false, error: '仅可编辑拟造记录' }, 403);

    const body = await c.req.json().catch(() => ({}));
    const reason = body.reason !== undefined ? String(body.reason).trim().slice(0, 200) : rec.reason;
    if (!reason) return c.json({ ok: false, error: '原因不能为空' }, 400);

    let type = rec.type, absPoints = Number(rec.points || 0);
    if (body.points !== undefined) {
      const pts = parseInt(body.points);
      if (!Number.isInteger(pts) || pts === 0) return c.json({ ok: false, error: '分值需为非零整数' }, 400);
      type = pts > 0 ? 'add' : 'sub';
      absPoints = Math.abs(pts);
    }
    const time = body.time !== undefined ? (Number(body.time) || rec.created_at) : rec.created_at;
    const operator = body.operator !== undefined ? (String(body.operator).trim().slice(0, 30) || 'device') : rec.operator;

    const newRec = { ...rec, type, reason, points: absPoints, operator, created_at: time };
    const diff = deltaOf(newRec) - deltaOf(rec);
    const sid = await studentIdOf(db, rec);
    const stuBefore = sid != null ? await db.get('SELECT * FROM students WHERE id=?', sid) : null;
    const t = now();

    await db.tx(async () => {
      await db.run('UPDATE point_records SET type=?, reason=?, points=?, operator=?, created_at=? WHERE uid=?',
        type, reason, absPoints, operator, time, recUid);
      if (sid != null && diff !== 0) {
        await db.run('UPDATE students SET points=points+?, updated_at=? WHERE id=?', diff, t, sid);
      }
    });
    if (stuBefore && diff !== 0) {
      await writeSyncEvent(db, { tbl: 'students', row_uid: stuBefore.uid, op: 'upsert', snapshot: {
        uid: stuBefore.uid, name: stuBefore.name, student_no: stuBefore.student_no, group_id: stuBefore.group_id,
        group_uid: stuBefore.group_uid, points: Number(stuBefore.points || 0) + diff, avatar: stuBefore.avatar,
        created_at: stuBefore.created_at, updated_at: t, deleted: 0,
      }, origin: ORIGIN(c) });
    }
    await writeSyncEvent(db, { tbl: 'point_records', row_uid: recUid, op: 'patch', snapshot: {
      uid: recUid, student_id: rec.student_id, student_uid: rec.student_uid, student_name: rec.student_name,
      group_name: rec.group_name, type, reason, points: absPoints, operator,
      apply: 1, hidden: rec.hidden ? 1 : 0, created_at: time, fabricated: 1,
    }, apply_delta: 1, origin: ORIGIN(c) });
    return c.json({ ok: true });
  });

  // v5.6: DELETE /points/fabricate/:uid — 仅 super，删除拟造记录（回滚其对积分的影响）
  app.delete('/points/fabricate/:uid', async (c) => {
    const me = await verifyUser(c);
    if (!me || me.role !== 'super') return c.json({ ok: false, error: '需要超管权限' }, 403);
    const db = c.get('db');
    const recUid = c.req.param('uid');
    const rec = await db.get('SELECT * FROM point_records WHERE uid=?', recUid);
    if (!rec) return c.json({ ok: false, error: '记录不存在' }, 404);
    if (!rec.fabricated) return c.json({ ok: false, error: '仅可删除拟造记录' }, 403);

    const delta = deltaOf(rec);
    const sid = await studentIdOf(db, rec);
    const stuBefore = sid != null ? await db.get('SELECT * FROM students WHERE id=?', sid) : null;
    const t = now();
    await db.tx(async () => {
      await db.run('DELETE FROM point_records WHERE uid=?', recUid);
      if (sid != null && delta !== 0) {
        await db.run('UPDATE students SET points=points-?, updated_at=? WHERE id=?', delta, t, sid);
      }
    });
    if (stuBefore && delta !== 0) {
      await writeSyncEvent(db, { tbl: 'students', row_uid: stuBefore.uid, op: 'upsert', snapshot: {
        uid: stuBefore.uid, name: stuBefore.name, student_no: stuBefore.student_no, group_id: stuBefore.group_id,
        group_uid: stuBefore.group_uid, points: Number(stuBefore.points || 0) - delta, avatar: stuBefore.avatar,
        created_at: stuBefore.created_at, updated_at: t, deleted: 0,
      }, origin: ORIGIN(c) });
    }
    await writeSyncEvent(db, { tbl: 'point_records', row_uid: recUid, op: 'delete', snapshot: {
      uid: recUid, student_uid: rec.student_uid, type: rec.type, points: rec.points,
    }, apply_delta: 1, origin: ORIGIN(c) });
    return c.json({ ok: true });
  });

  return app;
}
