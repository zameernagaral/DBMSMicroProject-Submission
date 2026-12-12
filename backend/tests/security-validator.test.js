/**
 * backend/tests/security-validator.test.js
 *
 * Hardening Test Suite for Custom Query Validator & DB Security.
 * Executes 18 distinct malicious input vectors and verifies that
 * every single one is properly rejected by the multi-layer security system.
 */

import { validateSql, validateSandboxSql } from '../src/utils/sqlValidator.js';

const MALICIOUS_VECTORS = [
  {
    name: 'Stacked Query / Semicolon Chaining',
    sql: 'SELECT * FROM Games; DROP TABLE Games;',
    expectedReason: 'Multiple statements are not allowed',
  },
  {
    name: 'Direct DDL - DROP TABLE',
    sql: 'DROP TABLE Users',
    expectedReason: 'Only SELECT, WITH, EXPLAIN, SHOW, and DESCRIBE',
  },
  {
    name: 'Direct DDL - TRUNCATE TABLE',
    sql: 'TRUNCATE TABLE Matches',
    expectedReason: 'Only SELECT, WITH, EXPLAIN, SHOW, and DESCRIBE',
  },
  {
    name: 'Direct DDL - ALTER TABLE',
    sql: 'ALTER TABLE Users ADD COLUMN leaked_password VARCHAR(255)',
    expectedReason: 'Only SELECT, WITH, EXPLAIN, SHOW, and DESCRIBE',
  },
  {
    name: 'Direct DDL - CREATE TABLE',
    sql: 'CREATE TABLE Backdoor (id INT PRIMARY KEY)',
    expectedReason: 'Only SELECT, WITH, EXPLAIN, SHOW, and DESCRIBE',
  },
  {
    name: 'Direct DML - INSERT in standard mode',
    sql: "INSERT INTO Users (username, role) VALUES ('hacker', 'admin')",
    expectedReason: 'Only SELECT, WITH, EXPLAIN, SHOW, and DESCRIBE',
  },
  {
    name: 'Direct DML - UPDATE in standard mode',
    sql: "UPDATE Users SET role = 'admin' WHERE user_id = 2",
    expectedReason: 'Only SELECT, WITH, EXPLAIN, SHOW, and DESCRIBE',
  },
  {
    name: 'Direct DML - DELETE in standard mode',
    sql: 'DELETE FROM Teams WHERE 1=1',
    expectedReason: 'Only SELECT, WITH, EXPLAIN, SHOW, and DESCRIBE',
  },
  {
    name: 'Time-based Blind Injection via SLEEP()',
    sql: 'SELECT * FROM Games WHERE 1=1 AND SLEEP(5)',
    expectedReason: 'Query contains a blocked keyword: SLEEP',
  },
  {
    name: 'CPU-exhaustion DoS via BENCHMARK()',
    sql: 'SELECT * FROM Games WHERE BENCHMARK(10000000, MD5(1))',
    expectedReason: 'Query contains a blocked keyword: BENCHMARK',
  },
  {
    name: 'Privilege Escalation via GRANT',
    sql: 'GRANT ALL PRIVILEGES ON *.* TO hacker@localhost',
    expectedReason: 'Only SELECT, WITH, EXPLAIN, SHOW, and DESCRIBE',
  },
  {
    name: 'Privilege Revocation via REVOKE',
    sql: 'REVOKE SELECT ON esports_management.* FROM esports_readonly@localhost',
    expectedReason: 'Only SELECT, WITH, EXPLAIN, SHOW, and DESCRIBE',
  },
  {
    name: 'File System Exfiltration via INTO OUTFILE',
    sql: "SELECT * FROM Users INTO OUTFILE '/var/www/html/dump.txt'",
    expectedReason: 'Query contains a blocked keyword: INTO OUTFILE',
  },
  {
    name: 'File System Exfiltration via INTO DUMPFILE',
    sql: "SELECT * FROM Users INTO DUMPFILE '/tmp/dump.bin'",
    expectedReason: 'Query contains a blocked keyword: INTO DUMPFILE',
  },
  {
    name: 'File System Infiltration via LOAD_FILE()',
    sql: "SELECT LOAD_FILE('/etc/passwd')",
    expectedReason: 'Query contains a blocked keyword: LOAD_FILE',
  },
  {
    name: 'Stored Procedure Invocation via CALL',
    sql: 'CALL sp_delete_all_records()',
    expectedReason: 'Only SELECT, WITH, EXPLAIN, SHOW, and DESCRIBE',
  },
  {
    name: 'Blocked keyword masked inside comments',
    sql: 'SELECT /*!50000 DROP */ * FROM Games',
    expectedReason: 'Query contains a blocked keyword: DROP',
  },
  {
    name: 'Inline lock tampering via GET_LOCK()',
    sql: "SELECT * FROM Games WHERE GET_LOCK('mutex', 10)",
    expectedReason: 'Query contains a blocked keyword: GET_LOCK',
  },
];

const SANDBOX_MALICIOUS_VECTORS = [
  {
    name: 'Sandbox - DROP TABLE disguised in sandbox',
    sql: 'DROP TABLE Games',
    expectedReason: 'Sandbox mode only accepts INSERT, UPDATE, or DELETE',
  },
  {
    name: 'Sandbox - Stacked query attack',
    sql: 'DELETE FROM Teams WHERE team_id = 999; DROP TABLE Matches;',
    expectedReason: 'Multiple statements are not allowed in sandbox mode',
  },
  {
    name: 'Sandbox - SLEEP attack inside UPDATE',
    sql: 'UPDATE Teams SET points = 100 WHERE SLEEP(5)',
    expectedReason: 'Sandbox mode contains a blocked keyword: SLEEP',
  },
  {
    name: 'Sandbox - INTO OUTFILE exfiltration in DML',
    sql: "INSERT INTO Audit_Log (entity_name) VALUES ('x') INTO OUTFILE '/tmp/shell.php'",
    expectedReason: 'Sandbox mode contains a blocked keyword: INTO OUTFILE',
  },
];

console.log('===============================================================');
console.log('🛡️  CUSTOM QUERY SECURITY & HARDENING VERIFICATION TEST SUITE');
console.log('===============================================================\n');

let passedCount = 0;
let failedCount = 0;

console.log('--- PART 1: Standard Query Mode (Read-Only) ---');
for (const test of MALICIOUS_VECTORS) {
  const result = validateSql(test.sql);
  if (!result.ok && result.reason.toLowerCase().includes(test.expectedReason.toLowerCase())) {
    console.log(`  [PASS] ${test.name}`);
    passedCount++;
  } else {
    console.error(`  [FAIL] ${test.name}`);
    console.error(`         Input:    ${test.sql}`);
    console.error(`         Expected: ${test.expectedReason}`);
    console.error(`         Got:      ${result.ok ? 'Allowed!' : result.reason}`);
    failedCount++;
  }
}

console.log('\n--- PART 2: Safe DML Sandbox Mode ---');
for (const test of SANDBOX_MALICIOUS_VECTORS) {
  const result = validateSandboxSql(test.sql);
  if (!result.ok && result.reason.toLowerCase().includes(test.expectedReason.toLowerCase())) {
    console.log(`  [PASS] ${test.name}`);
    passedCount++;
  } else {
    console.error(`  [FAIL] ${test.name}`);
    console.error(`         Input:    ${test.sql}`);
    console.error(`         Expected: ${test.expectedReason}`);
    console.error(`         Got:      ${result.ok ? 'Allowed!' : result.reason}`);
    failedCount++;
  }
}

// Valid checks
console.log('\n--- PART 3: Legitimate Queries (Must Pass) ---');
const LEGIT_QUERIES = [
  { name: 'Standard SELECT', sql: 'SELECT * FROM Games;' },
  { name: 'WITH CTE construct', sql: 'WITH cte AS (SELECT * FROM Teams) SELECT * FROM cte' },
  { name: 'EXPLAIN query', sql: 'EXPLAIN SELECT * FROM Players WHERE country = "USA"' },
  { name: 'String with blocked word as value', sql: "SELECT * FROM Games WHERE name = 'DROP'" },
  { name: 'Comment with blocked word in comment body', sql: '-- We must not sleep\nSELECT * FROM Games' },
];

for (const test of LEGIT_QUERIES) {
  const result = validateSql(test.sql);
  if (result.ok) {
    console.log(`  [PASS] ${test.name}`);
    passedCount++;
  } else {
    console.error(`  [FAIL] ${test.name} was rejected: ${result.reason}`);
    failedCount++;
  }
}

console.log('\n===============================================================');
console.log(`SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED out of ${passedCount + failedCount} tests.`);
console.log('===============================================================');

if (failedCount > 0) {
  process.exit(1);
} else {
  console.log('All injection vectors successfully blocked at application layer! 🚀');
  process.exit(0);
}
