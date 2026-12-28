// Written by hand from ChuyGonzalezDev/BK_HospitalApi @ 7112e6b (T-P9-04). No source is stored here:
// build.ts reads each line from a clone and checks that it still contains `has`.
export const ROOMS = [
  { id: 'gate', name: '大門', job: '看申請要去哪個單位', files: ['index.ts', 'routes/'] },
  { id: 'guard', name: '警衛室', job: '看通行證', files: ['middlewares/ValidateToken.ts'] },
  {
    id: 'check',
    name: '檢查站',
    job: '看申請寫得對不對',
    files: ['routes/ 的檢查清單', 'helpers/Validators.ts'],
  },
  { id: 'office', name: '辦公室', job: '真正處理申請', files: ['controllers/'] },
  { id: 'store', name: '倉庫', job: '存資料，也有自己的限制', files: ['models/', '資料庫'] },
] as const;
export type RoomId = (typeof ROOMS)[number]['id'];

export interface Ref {
  file: string;
  line: number;
  has: string;
  why: string;
}
export interface Case {
  /** What is asked for. */
  what: string;
  who: string[];
  note: string;
  /** The room that turns it down; none when it goes through. */
  stop?: RoomId;
  /** The last room it visits when nothing stops it. */
  end?: RoomId;
  /** A room it goes around. */
  skips?: RoomId;
  /** Short name in the handbook. */
  rule: string;
  /** What the sender gets to read. */
  reply: string;
  lesson: string;
  code: Ref[];
}

export const CASES = {
  ok: {
    what: '新增醫師',
    who: ['Marco Díaz', 'Sofía Luna', 'Hugo Paz', 'Elena Mora', 'Pablo Gil'],
    note: '資料齊全',
    rule: '資料齊全就會存進倉庫',
    reply: '新增成功',
    lesson: '一筆申請會依序走過五間：大門、警衛室、檢查站、辦公室、倉庫。沒有人擋，就會存進倉庫。',
    code: [
      {
        file: 'index.ts',
        line: 37,
        has: 'doctorRouter',
        why: '大門：醫師的申請交給 routes/Doctor.ts',
      },
      {
        file: 'controllers/DoctorsController.ts',
        line: 45,
        has: 'save',
        why: '辦公室：把醫師存進倉庫',
      },
    ],
  },
  surname: {
    what: '新增醫師',
    who: ['Luis García', 'Rosa García', 'Iván García'],
    note: '和 Ana García 同姓',
    stop: 'store',
    rule: '姓氏不能重複',
    reply: '請找管理員',
    lesson:
      '姓氏不能重複，但檢查站沒有查。申請一路走到倉庫才被擋下，辦公室不知道原因，只好回答「請找管理員」。',
    code: [
      { file: 'models/Doctor.ts', line: 17, has: 'unique: true', why: '倉庫：姓氏必須是唯一的' },
      {
        file: 'controllers/DoctorsController.ts',
        line: 54,
        has: 'administrador',
        why: '辦公室：存不進去時，一律這樣回答',
      },
    ],
  },
  email: {
    what: '新增醫師',
    who: ['Eva Ruiz', 'Tomás Vega', 'Clara Ríos'],
    note: '信箱和 Ana 相同',
    stop: 'check',
    rule: '醫師信箱不能重複',
    reply: '這個信箱已經登記過',
    lesson: '檢查站會先查信箱有沒有人用過。提早擋下，所以能清楚說出原因。',
    code: [
      {
        file: 'routes/Doctor.ts',
        line: 36,
        has: 'existDoctorEmail',
        why: '新增醫師的檢查清單，列了這一項',
      },
      {
        file: 'helpers/Validators.ts',
        line: 49,
        has: 'existEmail',
        why: '檢查站：找到相同信箱就擋下',
      },
    ],
  },
  phone: {
    what: '新增醫師',
    who: ['Diego Sol', 'Nora Cruz', 'Raúl Peña'],
    note: '電話只有 8 碼',
    stop: 'check',
    rule: '電話要剛好 10 碼',
    reply: '電話必須是 10 碼',
    lesson: '欄位格式也在檢查站看。這種簡單的檢查，直接寫在 routes 的檢查清單裡。',
    code: [
      { file: 'routes/Doctor.ts', line: 32, has: 'isLength', why: '檢查清單：電話長度必須是 10' },
    ],
  },
  noPass: {
    what: '新增醫師',
    who: ['Inés Rey', 'Óscar Lara', 'Julia Mena'],
    note: '沒帶通行證',
    stop: 'guard',
    rule: '沒有通行證不能進來',
    reply: '申請裡沒有通行證',
    lesson:
      '通行證就是登入後拿到的憑證。警衛室排在檢查站前面，沒有通行證的人，資料對不對都不會看。',
    code: [
      {
        file: 'middlewares/ValidateToken.ts',
        line: 16,
        has: '!token',
        why: '警衛室：沒有憑證就擋下',
      },
      { file: 'routes/Doctor.ts', line: 26, has: 'validateJWT', why: '警衛室排在檢查清單的第一項' },
    ],
  },
  nurse: {
    what: '新增護理師',
    who: ['Lola Sanz', 'Bruno Vidal', 'Alma Cano'],
    note: '資料齊全',
    stop: 'gate',
    rule: '沒有護理師這個單位',
    reply: '找不到這個位置',
    lesson:
      '大門只認得登入、使用者、醫院、醫師四個單位。要加入護理師功能，就從這裡開始：先開一條新的路。',
    code: [
      { file: 'index.ts', line: 34, has: 'authRouter', why: '大門：四個單位從這一行開始列' },
      { file: 'index.ts', line: 37, has: 'doctorRouter', why: '最後一個單位，後面沒有護理師' },
    ],
  },
  closed: {
    what: '新增醫師',
    who: ['Marta Gil', 'Andrés Oro', 'Lucía Pinto'],
    note: '所屬醫院已停用',
    rule: '醫院停用了也不會擋',
    reply: '新增成功',
    lesson:
      '意外嗎？沒有任何一間會看這件事。檢查清單只確認醫院欄位有填，沒有查那家醫院是否還在使用。',
    code: [{ file: 'routes/Doctor.ts', line: 35, has: 'hospital', why: '檢查清單：只看有沒有填' }],
  },
  first: {
    what: '新增醫師',
    who: ['Ana Soto', 'Ana Prado', 'Ana Vera'],
    note: '和 Ana García 同名',
    stop: 'store',
    rule: '名字也不能重複',
    reply: '請找管理員',
    lesson: '名字和姓氏分開計算，各自都不能重複。這條限制同樣寫在倉庫，檢查站不知道。',
    code: [
      { file: 'models/Doctor.ts', line: 16, has: 'unique: true', why: '倉庫：名字必須是唯一的' },
    ],
  },
  offDoctor: {
    what: '修改醫師',
    who: ['Jorge Rivas', 'Pilar Nieto', 'Saúl Campos'],
    note: '這位醫師已停用',
    stop: 'check',
    rule: '停用的醫師不能修改',
    reply: '這位醫師不在啟用狀態',
    lesson: '修改之前，檢查站會先確認這位醫師存在，而且還在使用中。',
    code: [
      {
        file: 'routes/Doctor.ts',
        line: 55,
        has: 'existDoctorById',
        why: '修改醫師的檢查清單，列了這一項',
      },
      {
        file: 'helpers/Validators.ts',
        line: 62,
        has: '!exist.status',
        why: '檢查站：已停用就擋下',
      },
    ],
  },
  offLogin: {
    what: '登入',
    who: ['María', 'Emilio', 'Teresa'],
    note: '帳號已停用',
    stop: 'office',
    end: 'office',
    skips: 'guard',
    rule: '停用的帳號不能登入',
    reply: '帳號或密碼不正確',
    lesson: '登入的人還沒有通行證，所以走天橋，直接繞過警衛室。帳號能不能用，是辦公室自己看的。',
    code: [
      { file: 'routes/Auth.ts', line: 10, has: 'post', why: '登入的檢查清單裡沒有警衛室' },
      {
        file: 'controllers/AuthController.ts',
        line: 22,
        has: '!user.status',
        why: '辦公室：帳號停用就拒絕',
      },
    ],
  },
  badPass: {
    what: '登入',
    who: ['Felipe', 'Irene', 'Gael'],
    note: '密碼打錯',
    stop: 'office',
    end: 'office',
    skips: 'guard',
    rule: '密碼要正確',
    reply: '帳號或密碼不正確',
    lesson: '檢查站只看密碼有沒有填。密碼對不對，要到辦公室才會核對。',
    code: [
      { file: 'routes/Auth.ts', line: 12, has: 'password', why: '檢查清單：只看有沒有填' },
      {
        file: 'controllers/AuthController.ts',
        line: 30,
        has: '!isValid',
        why: '辦公室：密碼不符就拒絕',
      },
    ],
  },
  offUser: {
    what: '新增醫師',
    who: ['Olga Reyes', 'Dario Ponce', 'Vera Salas'],
    note: '送件人的帳號已停用',
    stop: 'guard',
    rule: '停用的人，通行證也失效',
    reply: '通行證無效',
    lesson: '警衛室不只看通行證真假，還會查送件人的帳號。帳號一停用，手上的通行證就不能用了。',
    code: [
      {
        file: 'middlewares/ValidateToken.ts',
        line: 38,
        has: '!user.status',
        why: '警衛室：送件人已停用就擋下',
      },
    ],
  },
} satisfies Record<string, Case>;
export type CaseId = keyof typeof CASES;
export const caseOf = (id: CaseId): Case => CASES[id];

/** How the project already does what the player adds after the second night. */
export const SAMPLE: Ref = {
  file: 'helpers/Validators.ts',
  line: 47,
  has: 'findOne({ email })',
  why: '檢查站現在這樣查信箱。照著寫一個查姓氏的，再列進 routes/Doctor.ts 的檢查清單',
};
export interface Trial {
  what: string;
  who: string;
  note: string;
  stop?: RoomId;
  reply: string;
  /** It ended the way it should. */
  good: boolean;
}
/**
 * What happens to two requests when the surname check is put in a room. The gate and the guard see every
 * doctor request, and an edit must send the surname again (routes/Doctor.ts:46), so Ana meets herself.
 */
export function tryRepair(room: RoomId): { trials: Trial[]; why: string } {
  const early = room === 'gate' || room === 'guard';
  const luis = { what: '新增醫師', who: 'Luis García', note: '和 Ana García 同姓' };
  const ana = { what: '修改醫師', who: 'Ana García', note: '只換自己的電話' };
  return {
    trials: [
      room === 'store'
        ? { ...luis, stop: room, reply: '請找管理員', good: false }
        : { ...luis, stop: room, reply: '姓氏 García 已經登記過', good: true },
      early
        ? { ...ana, stop: room, reply: '姓氏 García 已經登記過', good: false }
        : { ...ana, reply: '修改成功', good: true },
    ],
    why: {
      gate: '大門不分新增還是修改，醫師的申請全都會查。Ana 修改時也要填姓氏，結果被自己的姓氏擋住。',
      guard: '警衛室是大家共用的，新增和修改都會經過。Ana 修改時也要填姓氏，結果被自己的姓氏擋住。',
      check: '檢查站的清單是每種申請各有一份，所以可以只查「新增醫師」。信箱本來就是這樣查的。',
      office:
        '新增和修改由不同的人處理，所以可以只查「新增」。不過這個專案把「有沒有重複」都放在檢查站，放那裡以後比較好找。',
      store: '倉庫本來就會擋。問題是它擋下時，辦公室說不出原因，對方看到的還是同一句話。',
    }[room],
  };
}
