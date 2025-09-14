@echo off
echo === ORBITA MIDI Player Quick Deploy ===
echo.
echo This will deploy your app to GitHub Pages automatically.
echo.

REM Check if git is installed
git --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Git is not installed. Please install Git first.
    pause
    exit /b 1
)

REM Check if gh CLI is installed
gh --version >nul 2>&1
if %errorlevel% neq 0 (
    echo GitHub CLI not found. Installing...
    winget install --id GitHub.cli
)

echo Creating GitHub repository...
gh repo create orbita-midi-player --public --source=. --remote=origin --push

echo.
echo Enabling GitHub Pages...
gh api repos/:owner/:repo/pages -f source="{""branch"":""main"",""path"":""/""}" --method POST

echo.
echo ========================================
echo DEPLOYMENT COMPLETE!
echo.
echo Your app will be live in 2-3 minutes at:
echo https://YOUR-GITHUB-USERNAME.github.io/orbita-midi-player/
echo.
echo (Replace YOUR-GITHUB-USERNAME with your actual GitHub username)
echo ========================================
pause
