const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const XLSX = require("xlsx");
const {
  buildOutputFilename,
  parseBirthDate,
  parseExcelRows,
  parsePhone,
  validateInputs,
  writeWorkbook,
} = require("../src/shared/accountTool");

const sampleText = `abcdefg@abc.com
abc123!
성
이름
20010101
+82 01012341234

joy4820@naver.com
sd3445@qwe
이주혜
19830724
01063639813`;

test("builds filename from weverse notice link and proxy", () => {
  const result = buildOutputFilename("https://weverse.io/evan/notice/37046?hl=zh-cn", "hici");
  assert.deepEqual(result.errors, []);
  assert.equal(result.filename, "evan-37046-hici.xlsx");
});

test("parses the provided account text into import rows", () => {
  const result = validateInputs({
    noticeLink: "https://weverse.io/evan/notice/37046",
    proxy: "hici",
    rawText: sampleText,
  });

  assert.equal(result.valid, true);
  assert.equal(result.filenameInfo.filename, "evan-37046-hici.xlsx");
  assert.equal(result.accounts.length, 2);

  assert.deepEqual(
    result.accounts.map((account) => ({
      email: account.email,
      password: account.password,
      lastName: account.lastName,
      firstName: account.firstName,
      phoneCountryCode: account.phoneCountryCode,
      phoneNumber: account.phoneNumber,
      birthDate: account.birthDate,
      errors: account.errors,
    })),
    [
      {
        email: "abcdefg@abc.com",
        password: "abc123!",
        lastName: "성",
        firstName: "이름",
        phoneCountryCode: "82",
        phoneNumber: "01012341234",
        birthDate: "20010101",
        errors: [],
      },
      {
        email: "joy4820@naver.com",
        password: "sd3445@qwe",
        lastName: "이",
        firstName: "주혜",
        phoneCountryCode: "82",
        phoneNumber: "01063639813",
        birthDate: "19830724",
        errors: [],
      },
    ],
  );
});

test("accepts common custom birth date formats and normalizes output", () => {
  const cases = [
    ["20010101", "20010101"],
    ["2001-1-1", "20010101"],
    ["2001/01/01", "20010101"],
    ["2001.01.01", "20010101"],
    ["2001年1月1日", "20010101"],
    ["2001년1월1일", "20010101"],
    ["01/01/2001", "20010101"],
  ];

  for (const [input, expected] of cases) {
    assert.equal(parseBirthDate(input), expected, input);
  }
});

test("rejects birth dates without an explicit four digit year", () => {
  for (const input of ["001111", "010101", "1-1-01"]) {
    const result = validateInputs({
      noticeLink: "https://weverse.io/evan/notice/37046",
      proxy: "hici",
      rawText: `user@example.com\npassword!\nCHANG\nFLORA\n${input}\n+82 01076053765`,
    });

    assert.equal(result.valid, false, input);
    assert.match(result.accounts[0].errors.join(";"), /生日格式应包含4位年份/, input);
  }
});

test("supports known phone country codes and normalizes Korean local numbers", () => {
  assert.deepEqual(parsePhone("+82 10-1234-1234"), {
    phoneCountryCode: "82",
    phoneNumber: "01012341234",
    errors: [],
  });
  assert.deepEqual(parsePhone("01063639813"), {
    phoneCountryCode: "82",
    phoneNumber: "01063639813",
    errors: [],
  });
  assert.deepEqual(parsePhone("+86 138 0013 8000"), {
    phoneCountryCode: "86",
    phoneNumber: "13800138000",
    errors: [],
  });
  assert.deepEqual(parsePhone("81 90-1234-5678"), {
    phoneCountryCode: "81",
    phoneNumber: "9012345678",
    errors: [],
  });
  assert.deepEqual(parsePhone("+852 5123 4567"), {
    phoneCountryCode: "852",
    phoneNumber: "51234567",
    errors: [],
  });
  assert.deepEqual(parsePhone("+886 912-345-678"), {
    phoneCountryCode: "886",
    phoneNumber: "912345678",
    errors: [],
  });
  assert.deepEqual(parsePhone("+61 412 345 678"), {
    phoneCountryCode: "61",
    phoneNumber: "412345678",
    errors: [],
  });
});

test("parses six-column excel rows without headers", () => {
  const accounts = parseExcelRows([
    ["mhy742@example.com", "qwer1234**", "문", "효영", 19891229, "+82 01066266048"],
    ["cn@example.com", "pass123!", "李", "小明", "1999/2/3", "+86 13800138000"],
  ], "sample.xlsx:Sheet3");

  assert.deepEqual(accounts.map((account) => ({
    source: account.source,
    email: account.email,
    password: account.password,
    lastName: account.lastName,
    firstName: account.firstName,
    phoneCountryCode: account.phoneCountryCode,
    phoneNumber: account.phoneNumber,
    birthDate: account.birthDate,
    errors: account.errors,
  })), [
    {
      source: "sample.xlsx:Sheet3",
      email: "mhy742@example.com",
      password: "qwer1234**",
      lastName: "문",
      firstName: "효영",
      phoneCountryCode: "82",
      phoneNumber: "01066266048",
      birthDate: "19891229",
      errors: [],
    },
    {
      source: "sample.xlsx:Sheet3",
      email: "cn@example.com",
      password: "pass123!",
      lastName: "李",
      firstName: "小明",
      phoneCountryCode: "86",
      phoneNumber: "13800138000",
      birthDate: "19990203",
      errors: [],
    },
  ]);
});

test("combines manual input and imported excel accounts", () => {
  const importedAccounts = parseExcelRows([
    ["excel@example.com", "excelpass!", "문", "효영", 19891229, "+82 01066266048"],
  ], "sample.xlsx:Sheet3");
  const result = validateInputs({
    noticeLink: "https://weverse.io/evan/notice/37046",
    proxy: "hici",
    rawText: sampleText,
    importedAccounts,
  });

  assert.equal(result.valid, true);
  assert.equal(result.accounts.length, 3);
  assert.equal(result.accounts[2].email, "excel@example.com");
});

test("writes excel with matching headers and text phone cells", () => {
  const result = validateInputs({
    noticeLink: "https://weverse.io/evan/notice/37046?hl=zh-cn",
    proxy: "hici",
    rawText: sampleText,
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weverse-tool-"));
  const filePath = path.join(dir, result.filenameInfo.filename);
  writeWorkbook(filePath, result.accounts);

  const workbook = XLSX.readFile(filePath, { cellNF: true });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];

  assert.deepEqual(["A1", "B1", "C1", "D1", "E1", "F1", "G1"].map((cell) => worksheet[cell].v), [
    "email",
    "password",
    "lastname",
    "firstname",
    "phonecountrycode",
    "phonenumber",
    "birthDate",
  ]);
  assert.equal(worksheet.A2.v, "abcdefg@abc.com");
  assert.equal(worksheet.C3.v, "이");
  assert.equal(worksheet.D3.v, "주혜");
  assert.equal(worksheet.E2.v, 82);
  assert.equal(worksheet.F2.t, "s");
  assert.equal(worksheet.F2.v, "01012341234");
  assert.equal(worksheet.F3.t, "s");
  assert.equal(worksheet.F3.v, "01063639813");
  assert.equal(worksheet.G2.v, 20010101);
});
