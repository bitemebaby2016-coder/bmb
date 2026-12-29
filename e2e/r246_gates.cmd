@echo off
rem R246 gates runner (sequential, writes logs + done marker). No labels/goto (Rule 12.2).
cd /d "D:\A PROJECT\Bite Me Baby"
if exist r246_gates_done.txt del r246_gates_done.txt
echo GATES_START > r246_gates_done.txt
call npm run lint > lint_r246.log 2>&1
echo LINT_EXIT=%ERRORLEVEL% >> r246_gates_done.txt
call npx tsc --noEmit > tsc_r246.log 2>&1
echo TSC_EXIT=%ERRORLEVEL% >> r246_gates_done.txt
call npx vitest run > vitest_r246.log 2>&1
echo VITEST_EXIT=%ERRORLEVEL% >> r246_gates_done.txt
call npm run build > build_r246.log 2>&1
echo BUILD_EXIT=%ERRORLEVEL% >> r246_gates_done.txt
echo GATES_END >> r246_gates_done.txt
