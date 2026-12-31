!macro customInstall
  ; Register Windows Explorer context menu entries for RJSP Archive Manager
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager" "" "Open with RJSP Archive Manager"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\command" "" '"$INSTDIR\RJSP Archive Manager.exe" "%1"'

  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPAddToArchive" "" "Add to Archive (RJSP)"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPAddToArchive" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPAddToArchive\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --add "%1"'
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Classes\*\shell\RJSPArchiveManager"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\RJSPAddToArchive"
!macroend
