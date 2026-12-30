@echo off
cd /d "%~dp0\.."
python -m pip install --upgrade pyinstaller
pyinstaller --noconfirm --clean --onefile --noconsole --name TabKeys --paths . --paths legacy-python --icon static\tabkeys.ico --add-data "static;static" --hidden-import bt_server --hidden-import updater --hidden-import version --hidden-import ws_util legacy-python\tray_win.py
echo.
echo Built dist\TabKeys.exe
pause
