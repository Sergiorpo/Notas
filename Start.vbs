' Abre MIS NOTAS v2.0 (index.html) como aplicacion: ventana propia, sin pestanas ni barra de direcciones.
' Colocar este archivo en la MISMA carpeta que index.html. Usa Edge y, si no esta, Chrome.
Option Explicit

Dim fso, sh, carpeta, html, url, exe, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

carpeta = fso.GetParentFolderName(WScript.ScriptFullName)
html = fso.BuildPath(carpeta, "index.html")

If Not fso.FileExists(html) Then
  MsgBox "No se encuentra index.html en la misma carpeta que este script:" & vbCrLf & carpeta, vbCritical, "MIS NOTAS v2.0"
  WScript.Quit 1
End If

exe = BuscarNavegador()
If exe = "" Then
  MsgBox "No se ha encontrado Microsoft Edge ni Google Chrome en este equipo.", vbCritical, "MIS NOTAS v2.0"
  WScript.Quit 1
End If

' Direccion file:// (admite rutas con espacios y rutas de red \\servidor\recurso)
url = Replace(html, "%", "%25")
url = Replace(url, " ", "%20")
url = Replace(url, "#", "%23")
url = Replace(url, "\", "/")
If Left(url, 2) = "//" Then
  url = "file:" & url
Else
  url = "file:///" & url
End If

cmd = Chr(34) & exe & Chr(34) & " --app=" & Chr(34) & url & Chr(34) & " --window-size=1360,860"
sh.Run cmd, 1, False

Function ClaveRegistro(clave)
  On Error Resume Next
  ClaveRegistro = sh.RegRead(clave)
  If Err.Number <> 0 Then ClaveRegistro = ""
  On Error GoTo 0
End Function

Function BuscarNavegador()
  Dim candidatos, c
  candidatos = Array( _
    ClaveRegistro("HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe\"), _
    sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"), _
    sh.ExpandEnvironmentStrings("%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"), _
    ClaveRegistro("HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe\"), _
    sh.ExpandEnvironmentStrings("%ProgramFiles%\Google\Chrome\Application\chrome.exe"), _
    sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"), _
    sh.ExpandEnvironmentStrings("%LocalAppData%\Google\Chrome\Application\chrome.exe"))
  BuscarNavegador = ""
  For Each c In candidatos
    If c <> "" Then
      If fso.FileExists(c) Then
        BuscarNavegador = c
        Exit Function
      End If
    End If
  Next
End Function
