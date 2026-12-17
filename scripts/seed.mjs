// npm run seed → fills the DEMO school (fictional data) if the database has no teachers yet.
// Runs over HTTPS (port 443) in one transaction, so it also works on networks that block port 5432.
import { neon } from "@neondatabase/serverless";
import { requireDatabaseUrl } from "./env.mjs";

const sql = neon(requireDatabaseUrl());
const [{ n: existing }] = await sql.query("select count(*)::int n from teachers");
if (existing > 0) {
  console.log("כבר יש נתוני הדגמה, לא נוצר דבר.");
  process.exit(0);
}

const q = []; // queries to run in one transaction
const add = (text, params = []) => q.push(sql.query(text, params));

const grades = [["ז׳", "middle"], ["ח׳", "middle"], ["ט׳", "middle"], ["י׳", "high"], ["י״א", "high"], ["י״ב", "high"]];
grades.forEach(([name, div], i) => add("insert into grades (id, name, division_id) values ($1,$2,$3)", [i + 1, name, div]));

const classes = [];
grades.forEach(([gname, div], g) => {
  for (const n of [1, 2]) {
    const id = classes.length + 1;
    const name = `${gname} ${n}`;
    classes.push({ id, name, division: div, idx: classes.length });
    add("insert into classes (id, name, grade_id) values ($1,$2,$3)", [id, name, g + 1]);
    add("insert into rooms (id, name) values ($1,$2)", [id, `חדר ${name}`]); // room id = class id
  }
});

const subjectNames = ["מתמטיקה", "עברית", "אנגלית", "ספרות", "היסטוריה", "אזרחות", "פיזיקה", "ביולוגיה", "ספורט", "תנ״ך"];
subjectNames.forEach((name, i) => add("insert into subjects (id, name) values ($1,$2)", [i + 1, name]));

const first = ["דנה", "יוסי", "מיכל", "אורי", "נועה", "רון", "שירה", "איתן", "תמר", "גיל", "ליאת", "עומר", "הדס", "אבי", "רינה", "עידו", "מירב", "נדב", "שרון", "אלון"];
const last = ["כהן", "לוי", "מזרחי", "פרץ", "ביטון", "אברהם", "דהן", "שמש"];
const pools = { middle: {}, high: {} };
let tid = 0;
for (let s = 1; s <= subjectNames.length; s++)
  for (let k = 0; k < 4; k++) {
    tid++;
    const name = `${first[(tid - 1) % first.length]} ${last[((tid - 1) * 3 + s) % last.length]}`;
    add("insert into teachers (id, name) values ($1,$2)", [tid, name]);
    add("insert into teacher_subjects values ($1,$2)", [tid, s]);
    // k=0 teaches both divisions, k=1 middle only, k=2,3 high only
    const divs = k === 0 ? ["middle", "high"] : k === 1 ? ["middle"] : ["high"];
    for (const d of divs) {
      add("insert into teacher_divisions values ($1,$2)", [tid, d]);
      (pools[d][s] ??= []).push(tid);
    }
  }

// Weekly schedule: conflict-free, leaves free hours for teachers
const busy = new Set();
let lessons = 0;
for (const c of classes) {
  for (let day = 0; day < 5; day++) {
    const lastPeriod = c.division === "middle" ? (day === 4 ? 6 : 7) : day === 4 ? 6 : 6 + (day % 2);
    for (let p = 1; p <= lastPeriod; p++) {
      for (let tryN = 0; tryN < subjectNames.length; tryN++) {
        const s = ((day * 3 + p * 2 + c.idx + tryN) % subjectNames.length) + 1;
        const t = (pools[c.division][s] ?? []).find((x) => !busy.has(`${x}:${day}:${p}`));
        if (!t) continue;
        busy.add(`${t}:${day}:${p}`);
        add("insert into weekly_lessons (day, period, class_id, teacher_id, subject_id, room_id) values ($1,$2,$3,$4,$5,$6)", [day, p, c.id, t, s, c.id]);
        lessons++;
        break;
      }
    }
  }
}
for (const t of ["grades", "classes", "rooms", "subjects", "teachers"])
  add(`select setval(pg_get_serial_sequence('${t}','id'), (select max(id) from ${t}))`);

await sql.transaction(q);
console.log(`✅ נתוני הדגמה נוצרו: ${classes.length} כיתות, ${tid} מורים, ${lessons} שיעורים שבועיים.`);
