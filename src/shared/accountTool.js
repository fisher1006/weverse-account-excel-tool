const XLSX = require("xlsx");

const HEADERS = [
  "email",
  "password",
  "lastname",
  "firstname",
  "phonecountrycode",
  "phonenumber",
  "birthDate",
];

const isBlank = (value) => !String(value ?? "").trim();

const normalizeEmail = (value) => String(value ?? "").trim().toLowerCase();

const SUPPORTED_COUNTRY_CODES = ["852", "886", "86", "82", "81", "61"];

function buildBirthDate(year, month, day) {
  if (String(year).length !== 4) return "";

  const fullYear = Number(year);
  const mm = Number(month);
  const dd = Number(day);

  if (!Number.isInteger(fullYear) || !Number.isInteger(mm) || !Number.isInteger(dd)) return "";
  if (fullYear < 1900 || fullYear > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31) return "";

  const dateUTC = new Date(Date.UTC(fullYear, mm - 1, dd));
  if (
    dateUTC.getUTCFullYear() !== fullYear ||
    dateUTC.getUTCMonth() !== mm - 1 ||
    dateUTC.getUTCDate() !== dd
  ) {
    return "";
  }

  return `${fullYear}${String(mm).padStart(2, "0")}${String(dd).padStart(2, "0")}`;
}

function parseDelimitedBirthDate(first, second, third) {
  const firstText = String(first);
  const thirdText = String(third);

  if (firstText.length === 4) {
    return buildBirthDate(first, second, third);
  }

  if (thirdText.length === 4) {
    const a = Number(first);
    const b = Number(second);
    if (a > 12) return buildBirthDate(third, second, first);
    if (b > 12) return buildBirthDate(third, first, second);
    return buildBirthDate(third, first, second);
  }

  return "";
}

function parseBirthDate(value) {
  if (value === null || value === undefined) return "";

  const strValue = String(value).trim();
  const compact = strValue.replace(/\s+/g, "");
  if (!compact) return "";

  if (/^\d{8}$/.test(compact)) {
    const yearFirst = buildBirthDate(compact.slice(0, 4), compact.slice(4, 6), compact.slice(6, 8));
    if (yearFirst) return yearFirst;
    return compact;
  }

  const localized = compact
    .replace(/[年月]/g, "-")
    .replace(/[日号]/g, "")
    .replace(/[년월]/g, "-")
    .replace(/일/g, "");
  const delimited = localized.match(/^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})$/);
  if (delimited) {
    const parsed = parseDelimitedBirthDate(delimited[1], delimited[2], delimited[3]);
    if (parsed) return parsed;
  }

  return compact;
}

function isValidBirthDate(value) {
  return /^(\d{8}|\d{4}-\d{2}-\d{2})$/.test(String(value ?? "").trim());
}

function splitBlocks(rawText) {
  return String(rawText ?? "")
    .split(/\r?\n\s*\r?\n/g)
    .map((block) => block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);
}

function splitFullName(fullName) {
  const name = String(fullName ?? "").trim();
  if (!name) return { lastName: "", firstName: "" };

  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return { lastName: parts[0], firstName: parts.slice(1).join(" ") };
  }

  const chars = Array.from(name);
  if (chars.length >= 2) {
    return { lastName: chars[0], firstName: chars.slice(1).join("") };
  }

  return { lastName: name, firstName: "" };
}

function parsePhone(rawPhone, defaultCountry = "82") {
  const original = String(rawPhone ?? "").trim();
  const result = {
    phoneCountryCode: "",
    phoneNumber: "",
    errors: [],
  };

  if (!original) {
    result.errors.push("手机号码不能为空");
    return result;
  }

  let country = "";
  let phone = "";
  const normalized = original.replace(/[()\-]/g, " ").replace(/\s+/g, " ").trim();

  const compactRaw = normalized.replace(/\s+/g, "");
  const hasExplicitPlus = compactRaw.startsWith("+");
  const digitsOnly = normalized.replace(/\D/g, "");

  const matchedCountry = SUPPORTED_COUNTRY_CODES.find((code) => digitsOnly.startsWith(code) && digitsOnly.length > code.length + 3);

  if (hasExplicitPlus && matchedCountry) {
    country = matchedCountry;
    phone = digitsOnly.slice(matchedCountry.length);
  } else if (hasExplicitPlus) {
    const rawCountry = digitsOnly.slice(0, 3);
    country = rawCountry;
    phone = digitsOnly.slice(rawCountry.length);
  } else if (matchedCountry && !digitsOnly.startsWith("0")) {
    country = matchedCountry;
    phone = digitsOnly.slice(matchedCountry.length);
  } else {
    country = defaultCountry;
    phone = digitsOnly;
  }

  if (country === "82" && /^10/.test(phone)) {
    phone = `0${phone}`;
  }

  result.phoneCountryCode = country;
  result.phoneNumber = phone;

  if (!SUPPORTED_COUNTRY_CODES.includes(country)) {
    result.errors.push(`国家码只支持 ${SUPPORTED_COUNTRY_CODES.join("、")}`);
  }

  if (!/^\d+$/.test(phone) || phone.length < 7) {
    result.errors.push("手机号码必须是纯数字，至少7位");
  }

  if (country === "82" && !phone.startsWith("010")) {
    result.errors.push("韩国手机号必须以010开头");
  }

  return result;
}

function createAccountFromFields(fields, index, source = "手动输入") {
  const phone = parsePhone(
    fields.phoneCountryCode ? `${fields.phoneCountryCode} ${fields.phoneNumber}` : fields.phoneNumber,
  );
  const birthDate = parseBirthDate(fields.birthDate);
  const account = {
    id: `account-${index}`,
    source,
    email: normalizeEmail(fields.email),
    password: String(fields.password ?? "").trim(),
    lastName: String(fields.lastName ?? "").trim(),
    firstName: String(fields.firstName ?? "").trim(),
    phoneCountryCode: phone.phoneCountryCode,
    phoneNumber: phone.phoneNumber,
    birthDate: isValidBirthDate(birthDate) ? birthDate : String(birthDate ?? "").trim(),
    errors: [],
  };

  if (isBlank(account.email)) {
    account.errors.push("邮箱不能为空");
  }

  if (isBlank(account.password)) {
    account.errors.push("密码不能为空");
  }

  if (isBlank(account.lastName) || isBlank(account.firstName)) {
    account.errors.push("姓名不能为空");
  }

  if (!isValidBirthDate(account.birthDate)) {
    account.errors.push("生日格式应包含4位年份，例如YYYYMMDD或YYYY-MM-DD");
  }

  account.errors.push(...phone.errors);
  return account;
}

function parseNoticeLink(link) {
  const value = String(link ?? "").trim();
  const match = value.match(/weverse\.io\/([^/?#]+)\/notice\/(\d+)/i);
  if (!match) {
    return { artist: "", noticeId: "", errors: ["公告链接格式应类似 https://weverse.io/evan/notice/37046"] };
  }

  return {
    artist: match[1],
    noticeId: match[2],
    errors: [],
  };
}

function sanitizeFilenamePart(value) {
  return String(value ?? "")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildOutputFilename(noticeLink, proxy) {
  const notice = parseNoticeLink(noticeLink);
  const proxyPart = sanitizeFilenamePart(proxy);
  const errors = [...notice.errors];

  if (!proxyPart) {
    errors.push("代理不能为空");
  }

  if (errors.length > 0) {
    return { filename: "", errors, ...notice };
  }

  return {
    filename: `${sanitizeFilenamePart(notice.artist)}-${notice.noticeId}-${proxyPart}.xlsx`,
    errors: [],
    ...notice,
  };
}

function parseAccountBlock(lines, index) {
  const errors = [];
  const account = {
    id: `account-${index}`,
    sourceLineCount: lines.length,
    email: normalizeEmail(lines[0]),
    password: String(lines[1] ?? "").trim(),
    lastName: "",
    firstName: "",
    phoneCountryCode: "",
    phoneNumber: "",
    birthDate: "",
    errors,
  };

  if (lines.length < 5) {
    errors.push("每个账号至少需要5行：邮箱、密码、姓名、生日、电话");
  }

  if (isBlank(account.email)) {
    errors.push("邮箱不能为空");
  }

  if (isBlank(account.password)) {
    errors.push("密码不能为空");
  }

  const detailLines = lines.slice(2);
  const birthIndex = detailLines.findIndex((line) => isValidBirthDate(parseBirthDate(line)));
  if (birthIndex === -1) {
    errors.push("生日格式应包含4位年份，例如YYYYMMDD或YYYY-MM-DD");
  } else {
    account.birthDate = parseBirthDate(detailLines[birthIndex]);
  }

  if (birthIndex !== -1) {
    const nameLines = detailLines.slice(0, birthIndex).filter(Boolean);
    const phoneRaw = detailLines.slice(birthIndex + 1).join(" ").trim();

    if (nameLines.length >= 2) {
      account.lastName = nameLines[0].trim();
      account.firstName = nameLines.slice(1).join(" ").trim();
    } else if (nameLines.length === 1) {
      const split = splitFullName(nameLines[0]);
      account.lastName = split.lastName;
      account.firstName = split.firstName;
    } else {
      errors.push("姓名不能为空");
    }

    const phone = parsePhone(phoneRaw);
    account.phoneCountryCode = phone.phoneCountryCode;
    account.phoneNumber = phone.phoneNumber;
    errors.push(...phone.errors);
  }

  if (isBlank(account.lastName) || isBlank(account.firstName)) {
    errors.push("姓名不能为空");
  }

  return account;
}

function compactRow(row) {
  const values = row.map((value) => String(value ?? "").trim());
  while (values.length > 0 && !values[values.length - 1]) {
    values.pop();
  }
  return values;
}

function isEmptyRow(row) {
  return compactRow(row).every((value) => !value);
}

function normalizeHeaderName(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

function getHeaderKey(value) {
  const name = normalizeHeaderName(value);
  const aliases = {
    email: "email",
    account: "email",
    邮箱: "email",
    账号: "email",
    password: "password",
    pass: "password",
    密码: "password",
    lastname: "lastName",
    surname: "lastName",
    familyname: "lastName",
    last: "lastName",
    姓: "lastName",
    firstname: "firstName",
    givenname: "firstName",
    first: "firstName",
    名: "firstName",
    名字: "firstName",
    birthdate: "birthDate",
    birthday: "birthDate",
    dob: "birthDate",
    生日: "birthDate",
    出生日期: "birthDate",
    phonecountrycode: "phoneCountryCode",
    countrycode: "phoneCountryCode",
    国家码: "phoneCountryCode",
    区号: "phoneCountryCode",
    phonenumber: "phoneNumber",
    phone: "phoneNumber",
    mobile: "phoneNumber",
    电话: "phoneNumber",
    手机: "phoneNumber",
    手机号: "phoneNumber",
  };
  return aliases[name] || "";
}

function rowLooksLikeHeader(row) {
  const keys = compactRow(row).map(getHeaderKey).filter(Boolean);
  return keys.includes("email") && keys.includes("password");
}

function parseExcelRows(rows, source = "Excel") {
  const dataRows = rows.filter((row) => !isEmptyRow(row));
  if (dataRows.length === 0) return [];

  if (rowLooksLikeHeader(dataRows[0])) {
    const headerKeys = compactRow(dataRows[0]).map(getHeaderKey);
    return dataRows.slice(1).map((row, index) => {
      const values = compactRow(row);
      const fields = {};
      headerKeys.forEach((key, columnIndex) => {
        if (key && fields[key] === undefined) {
          fields[key] = values[columnIndex] ?? "";
        }
      });
      return createAccountFromFields(fields, index, source);
    });
  }

  return dataRows.map((row, index) => {
    const values = compactRow(row);
    if (values.length >= 7) {
      return createAccountFromFields({
        email: values[0],
        password: values[1],
        lastName: values[2],
        firstName: values[3],
        phoneCountryCode: values[4],
        phoneNumber: values[5],
        birthDate: values[6],
      }, index, source);
    }

    if (values.length >= 6) {
      return createAccountFromFields({
        email: values[0],
        password: values[1],
        lastName: values[2],
        firstName: values[3],
        birthDate: values[4],
        phoneNumber: values[5],
      }, index, source);
    }

    if (values.length >= 5) {
      const split = splitFullName(values[2]);
      return createAccountFromFields({
        email: values[0],
        password: values[1],
        lastName: split.lastName,
        firstName: split.firstName,
        birthDate: values[3],
        phoneNumber: values[4],
      }, index, source);
    }

    const account = createAccountFromFields({}, index, source);
    account.errors.push("Excel每行至少需要5列：邮箱、密码、姓名、生日、电话");
    return account;
  });
}

function parseWorkbookBuffer(buffer, filename = "Excel") {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: false });
  return workbook.SheetNames.flatMap((sheetName) => {
    const worksheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "", raw: false });
    return parseExcelRows(rows, `${filename}:${sheetName}`);
  });
}

function dedupeAccounts(accounts) {
  const seenEmails = new Map();
  accounts.forEach((account) => {
    if (!account.email) return;
    if (seenEmails.has(account.email)) {
      account.errors.push("邮箱重复（在本批次中出现多次）");
      const first = seenEmails.get(account.email);
      if (!first.errors.includes("邮箱重复（在本批次中出现多次）")) {
        first.errors.push("邮箱重复（在本批次中出现多次）");
      }
    } else {
      seenEmails.set(account.email, account);
    }
  });
  return accounts;
}

function parseAccounts(rawText, importedAccounts = []) {
  const manualAccounts = splitBlocks(rawText).map((lines, index) => parseAccountBlock(lines, index));
  const normalizedImported = (importedAccounts || []).map((account, index) => ({
    ...account,
    id: `imported-${index}`,
    source: account.source || "Excel",
    errors: Array.isArray(account.errors) ? [...account.errors] : [],
  }));
  return dedupeAccounts([...manualAccounts, ...normalizedImported].map((account, index) => ({
    ...account,
    id: `account-${index}`,
  })));
}

function validateInputs({ noticeLink, proxy, rawText, importedAccounts }) {
  const filenameInfo = buildOutputFilename(noticeLink, proxy);
  const accounts = parseAccounts(rawText, importedAccounts);
  const errors = [...filenameInfo.errors];

  if (accounts.length === 0) {
    errors.push("请手动输入账号或导入Excel");
  }

  const invalidCount = accounts.filter((account) => account.errors.length > 0).length;
  if (invalidCount > 0) {
    errors.push(`${invalidCount}个账号存在问题，请先修正标红内容`);
  }

  return {
    filenameInfo,
    accounts,
    errors,
    valid: errors.length === 0,
  };
}

function accountToRow(account) {
  return {
    email: account.email,
    password: account.password,
    lastname: account.lastName,
    firstname: account.firstName,
    phonecountrycode: Number(account.phoneCountryCode),
    phonenumber: account.phoneNumber,
    birthDate: Number(account.birthDate),
  };
}

function buildWorkbook(accounts) {
  const rows = accounts.map(accountToRow);
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: HEADERS });
  worksheet["!cols"] = [
    { wch: 22 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
  ];

  for (let rowIndex = 2; rowIndex <= rows.length + 1; rowIndex += 1) {
    const phoneCell = worksheet[`F${rowIndex}`];
    if (phoneCell) {
      phoneCell.t = "s";
      phoneCell.v = String(phoneCell.v ?? "");
      phoneCell.z = "@";
    }
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Sheet3");
  return workbook;
}

function writeWorkbook(filePath, accounts) {
  const workbook = buildWorkbook(accounts);
  XLSX.writeFile(workbook, filePath, { bookType: "xlsx" });
}

module.exports = {
  HEADERS,
  parseBirthDate,
  parsePhone,
  parseExcelRows,
  parseWorkbookBuffer,
  parseNoticeLink,
  buildOutputFilename,
  parseAccounts,
  validateInputs,
  buildWorkbook,
  writeWorkbook,
};
