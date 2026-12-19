[Setup]
AppId={{5B43D792-15CA-4F90-9B88-3206B7607E06}
AppName=EmberDesk
AppVersion=0.1.1
VersionInfoVersion=0.1.1.0
VersionInfoDescription=EmberDesk Windows diagnostics for IT support
DefaultDirName={localappdata}\Programs\EmberDesk
DisableDirPage=no
DefaultGroupName=EmberDesk
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
MinVersion=10.0
WizardStyle=modern
SetupIconFile=..\assets\EmberDesk.ico
UninstallDisplayIcon={app}\EmberDesk.exe
OutputDir=..\dist
OutputBaseFilename=EmberDesk-Setup-x64
Compression=lzma2
SolidCompression=yes
CloseApplications=yes
RestartApplications=no
ChangesAssociations=no
[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; Flags: unchecked
[Files]
Source: "..\dist\EmberDesk.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\docs\*.md"; DestDir: "{app}\docs"; Flags: ignoreversion
Source: "..\docs\releases\0.1.1.md"; DestDir: "{app}\docs\releases"; Flags: ignoreversion
Source: "..\docs\images\dashboard.png"; DestDir: "{app}\docs\images"; Flags: ignoreversion
Source: "..\docs\images\troubleshoot.png"; DestDir: "{app}\docs\images"; Flags: ignoreversion
Source: "..\assets\icon.png"; DestDir: "{app}\assets"; Flags: ignoreversion
Source: "..\CHANGELOG.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\CONTRIBUTING.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\SECURITY.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\assets\*-LICENSE.txt"; DestDir: "{app}\assets"; Flags: ignoreversion
[Icons]
Name: "{group}\EmberDesk"; Filename: "{app}\EmberDesk.exe"
Name: "{autodesktop}\EmberDesk"; Filename: "{app}\EmberDesk.exe"; Tasks: desktopicon
[Run]
Filename: "{app}\EmberDesk.exe"; Description: "Launch EmberDesk"; Flags: nowait postinstall skipifsilent unchecked
[Code]
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if (CurUninstallStep = usPostUninstall) and (not UninstallSilent) then
    if MsgBox('Remove EmberDesk preferences, diagnostic history and WebView cache for this user? Exported files and battery reports will be retained.', mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
      DelTree(ExpandConstant('{localappdata}\EmberDesk\WebView'), True, True, True);
end;

