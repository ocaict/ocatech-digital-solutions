-- Legacy students added by hand (email only) need a completion step.
ALTER TABLE accounts ADD COLUMN needs_completion INTEGER NOT NULL DEFAULT 0;
ALTER TABLE students ADD COLUMN needs_completion INTEGER NOT NULL DEFAULT 0;

-- Mark the test legacy account created for ocatestemail@gmail.com.
UPDATE accounts SET needs_completion = 1
  WHERE lower(trim(email)) = 'ocatestemail@gmail.com' AND (password_hash IS NULL OR password_hash = '');
UPDATE students SET needs_completion = 1
  WHERE lower(trim(email)) = 'ocatestemail@gmail.com' AND (password_hash IS NULL OR password_hash = '');
