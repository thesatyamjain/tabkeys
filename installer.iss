#ifndef MyAppVersion
  #define MyAppVersion "0.7.13"
#endif

[Setup]
AppId={{9B2D3E7A-4F6C-4D28-9E71-2A7F8C4E5B10}
AppName=TabKeys
AppVersion={#MyAppVersion}
AppPublisher=thesatyamjain
AppPublisherURL=https://github.com/thesatyamjain/tabkeys
DefaultDirName={localappdata}\Programs\TabKeys
DefaultGroupName=TabKeys
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
OutputDir=dist
OutputBaseFilename=TabKeys-Setup-v{#MyAppVersion}
SetupIconFile=static\tabkeys.ico
UninstallDisplayIcon={app}\TabKeys.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
DisableProgramGroupPage=yes
CloseApplications=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Additional icons:"; Flags: unchecked
Name: "startup"; Description: "Start TabKeys automatically when I sign in to Windows"; GroupDescription: "Startup:"; Flags: unchecked

[Files]
Source: "dist\TabKeys-rust.exe"; DestDir: "{app}"; DestName: "TabKeys.exe"; Flags: ignoreversion

[Icons]
Name: "{group}\TabKeys"; Filename: "{app}\TabKeys.exe"
Name: "{group}\Uninstall TabKeys"; Filename: "{uninstallexe}"
Name: "{autodesktop}\TabKeys"; Filename: "{app}\TabKeys.exe"; Tasks: desktopicon
Name: "{userstartup}\TabKeys"; Filename: "{app}\TabKeys.exe"; Parameters: "--minimized"; Tasks: startup

[Run]
Filename: "{app}\TabKeys.exe"; Description: "Launch TabKeys"; Flags: nowait postinstall skipifsilent

[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
begin
  Exec('taskkill.exe', '/F /IM TabKeys.exe', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Sleep(300);
  Result := '';
end;
