; Build after PyInstaller:  iscc packaging\installer.iss
#define AppName "Interlocking Test Generator"
#define AppVersion "9.0"
[Setup]
AppId={{7B0B1B0E-6C1B-4E57-9A53-2F6F0D1A9C11}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher=Ni8towl
AppPublisherURL=https://github.com/ni8towl/gen_test_case
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename=InterlockingTestGenerator_Setup_{#AppVersion}
SetupIconFile=..\assets\app.ico
UninstallDisplayIcon={app}\InterlockingTestGenerator.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked
[Files]
Source: "..\dist\InterlockingTestGenerator\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion
[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\InterlockingTestGenerator.exe"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\InterlockingTestGenerator.exe"; Tasks: desktopicon
[Run]
Filename: "{app}\InterlockingTestGenerator.exe"; Description: "Start {#AppName}"; Flags: nowait postinstall skipifsilent
