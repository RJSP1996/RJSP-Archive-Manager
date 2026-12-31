!macro customInstall
  ; Clean up legacy flat v1.x context menu keys on upgrade
  DeleteRegKey HKCU "Software\Classes\*\shell\RJSPArchiveManager"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\RJSPAddToArchive"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\RJSPArchiveManager"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\RJSPArchiveManager"

  ; -------------------------------------------------------------------------
  ; WinRAR-style Cascading Context Menu for Files & Applications (*)
  ; -------------------------------------------------------------------------
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager" "MUIVerb" "RJSP Archive Manager"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager" "SubCommands" ""
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager" "MultiSelectModel" "Player"

  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\01_OpenWith" "MUIVerb" "Open with RJSP Archive Manager"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\01_OpenWith" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\01_OpenWith" "MultiSelectModel" "Player"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\01_OpenWith\command" "" '"$INSTDIR\RJSP Archive Manager.exe" "%1"'

  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\02_ExtractFiles" "MUIVerb" "Extract files..."
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\02_ExtractFiles" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\02_ExtractFiles" "AppliesTo" 'System.FileExtension:=".zip" OR System.FileExtension:=".zipx" OR System.FileExtension:=".rar" OR System.FileExtension:=".7z" OR System.FileExtension:=".tar" OR System.FileExtension:=".gz" OR System.FileExtension:=".gzip" OR System.FileExtension:=".tgz" OR System.FileExtension:=".tbz2" OR System.FileExtension:=".tbz" OR System.FileExtension:=".txz" OR System.FileExtension:=".tzst" OR System.FileExtension:=".bz2" OR System.FileExtension:=".xz" OR System.FileExtension:=".zst" OR System.FileExtension:=".lz4" OR System.FileExtension:=".cab" OR System.FileExtension:=".iso" OR System.FileExtension:=".wim"'
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\02_ExtractFiles\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --extract-to "%1"'

  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\03_ExtractHere" "MUIVerb" "Extract Here"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\03_ExtractHere" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\03_ExtractHere" "AppliesTo" 'System.FileExtension:=".zip" OR System.FileExtension:=".zipx" OR System.FileExtension:=".rar" OR System.FileExtension:=".7z" OR System.FileExtension:=".tar" OR System.FileExtension:=".gz" OR System.FileExtension:=".gzip" OR System.FileExtension:=".tgz" OR System.FileExtension:=".tbz2" OR System.FileExtension:=".tbz" OR System.FileExtension:=".txz" OR System.FileExtension:=".tzst" OR System.FileExtension:=".bz2" OR System.FileExtension:=".xz" OR System.FileExtension:=".zst" OR System.FileExtension:=".lz4" OR System.FileExtension:=".cab" OR System.FileExtension:=".iso" OR System.FileExtension:=".wim"'
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\03_ExtractHere\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --extract-here "%1"'

  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\04_ExtractToFolder" "MUIVerb" "Extract to subfolder\"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\04_ExtractToFolder" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\04_ExtractToFolder" "AppliesTo" 'System.FileExtension:=".zip" OR System.FileExtension:=".zipx" OR System.FileExtension:=".rar" OR System.FileExtension:=".7z" OR System.FileExtension:=".tar" OR System.FileExtension:=".gz" OR System.FileExtension:=".gzip" OR System.FileExtension:=".tgz" OR System.FileExtension:=".tbz2" OR System.FileExtension:=".tbz" OR System.FileExtension:=".txz" OR System.FileExtension:=".tzst" OR System.FileExtension:=".bz2" OR System.FileExtension:=".xz" OR System.FileExtension:=".zst" OR System.FileExtension:=".lz4" OR System.FileExtension:=".cab" OR System.FileExtension:=".iso" OR System.FileExtension:=".wim"'
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\04_ExtractToFolder\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --extract-folder "%1"'

  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\05_TestArchive" "MUIVerb" "Test archive"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\05_TestArchive" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegDWORD HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\05_TestArchive" "CommandFlags" 0x20
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\05_TestArchive" "AppliesTo" 'System.FileExtension:=".zip" OR System.FileExtension:=".zipx" OR System.FileExtension:=".rar" OR System.FileExtension:=".7z" OR System.FileExtension:=".tar" OR System.FileExtension:=".gz" OR System.FileExtension:=".gzip" OR System.FileExtension:=".tgz" OR System.FileExtension:=".tbz2" OR System.FileExtension:=".tbz" OR System.FileExtension:=".txz" OR System.FileExtension:=".tzst" OR System.FileExtension:=".bz2" OR System.FileExtension:=".xz" OR System.FileExtension:=".zst" OR System.FileExtension:=".lz4" OR System.FileExtension:=".cab" OR System.FileExtension:=".iso" OR System.FileExtension:=".wim"'
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\05_TestArchive\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --test "%1"'

  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\06_AddToArchive" "MUIVerb" "Add to archive..."
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\06_AddToArchive" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegDWORD HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\06_AddToArchive" "CommandFlags" 0x20
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\06_AddToArchive" "MultiSelectModel" "Player"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\06_AddToArchive\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --add "%1"'

  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\07_AddToZip" "MUIVerb" "Add to archive (.zip)"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\07_AddToZip" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\07_AddToZip" "MultiSelectModel" "Player"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\07_AddToZip\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --add-quick "%1"'

  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\08_AddTo7z" "MUIVerb" "Add to archive (.7z)"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\08_AddTo7z" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\08_AddTo7z" "MultiSelectModel" "Player"
  WriteRegStr HKCU "Software\Classes\*\shell\RJSPArchiveManager\shell\08_AddTo7z\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --add-quick-7z "%1"'

  ; -------------------------------------------------------------------------
  ; WinRAR-style Cascading Context Menu for Folders (Directory)
  ; -------------------------------------------------------------------------
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager" "MUIVerb" "RJSP Archive Manager"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager" "SubCommands" ""
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager" "MultiSelectModel" "Player"

  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\01_AddToArchive" "MUIVerb" "Add to archive..."
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\01_AddToArchive" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\01_AddToArchive" "MultiSelectModel" "Player"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\01_AddToArchive\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --add "%1"'

  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\02_AddToZip" "MUIVerb" "Add to archive (.zip)"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\02_AddToZip" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\02_AddToZip" "MultiSelectModel" "Player"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\02_AddToZip\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --add-quick "%1"'

  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\03_AddTo7z" "MUIVerb" "Add to archive (.7z)"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\03_AddTo7z" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\03_AddTo7z" "MultiSelectModel" "Player"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\03_AddTo7z\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --add-quick-7z "%1"'

  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\04_OpenWith" "MUIVerb" "Open folder in RJSP Archive Manager"
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\04_OpenWith" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegDWORD HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\04_OpenWith" "CommandFlags" 0x20
  WriteRegStr HKCU "Software\Classes\Directory\shell\RJSPArchiveManager\shell\04_OpenWith\command" "" '"$INSTDIR\RJSP Archive Manager.exe" "%1"'

  ; -------------------------------------------------------------------------
  ; Folder Background Context Menu (Directory\Background)
  ; -------------------------------------------------------------------------
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\RJSPArchiveManager" "MUIVerb" "RJSP Archive Manager"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\RJSPArchiveManager" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\RJSPArchiveManager" "SubCommands" ""

  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\RJSPArchiveManager\shell\01_OpenWith" "MUIVerb" "Open folder in RJSP Archive Manager"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\RJSPArchiveManager\shell\01_OpenWith" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\RJSPArchiveManager\shell\01_OpenWith\command" "" '"$INSTDIR\RJSP Archive Manager.exe" "%V"'

  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\RJSPArchiveManager\shell\02_AddToArchive" "MUIVerb" "Add folder to archive..."
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\RJSPArchiveManager\shell\02_AddToArchive" "Icon" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\RJSPArchiveManager\shell\02_AddToArchive\command" "" '"$INSTDIR\RJSP Archive Manager.exe" --add "%V"'

  ; Register "Open with" application handler & SendTo shortcut
  WriteRegStr HKCU "Software\Classes\Applications\RJSP Archive Manager.exe" "FriendlyAppName" "RJSP Archive Manager"
  WriteRegStr HKCU "Software\Classes\Applications\RJSP Archive Manager.exe\DefaultIcon" "" "$INSTDIR\RJSP Archive Manager.exe,0"
  WriteRegStr HKCU "Software\Classes\Applications\RJSP Archive Manager.exe\shell\open\command" "" '"$INSTDIR\RJSP Archive Manager.exe" "%1"'
  CreateShortCut "$SENDTO\RJSP Archive Manager.lnk" "$INSTDIR\RJSP Archive Manager.exe" "--add" "$INSTDIR\RJSP Archive Manager.exe" 0
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Classes\*\shell\RJSPArchiveManager"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\RJSPArchiveManager"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\RJSPAddToArchive"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\RJSPArchiveManager"
  DeleteRegKey HKCU "Software\Classes\Applications\RJSP Archive Manager.exe"
  Delete "$SENDTO\RJSP Archive Manager.lnk"
!macroend
