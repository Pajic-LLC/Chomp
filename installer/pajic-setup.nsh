; Pajić software setup presentation. Leave extraction, upgrade, registry,
; install location and uninstall machinery to electron-builder.
!ifndef PAJIC_SETUP_PRODUCT
  !define PAJIC_SETUP_PRODUCT "Chomp"
!endif
!ifndef PAJIC_SETUP_TAGLINE
  !define PAJIC_SETUP_TAGLINE "Create without boundaries."
!endif
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "${PAJIC_SETUP_PRODUCT}"
  !define MUI_WELCOMEPAGE_TEXT "${PAJIC_SETUP_TAGLINE}$\r$\n$\r$\nInstall ${PAJIC_SETUP_PRODUCT} on this PC. Choose where the application lives, then you're ready to create.$\r$\n$\r$\nA product by Pajić LLC."
  !define MUI_PAGE_CUSTOMFUNCTION_PRE PajicSetupWelcomePre
  !insertmacro MUI_PAGE_WELCOME
  Function PajicSetupWelcomePre
    ${If} ${isUpdated}
      Abort
    ${EndIf}
  FunctionEnd
!macroend
!macro customFinishPage
  !define MUI_FINISHPAGE_TITLE "Ready to create."
  !define MUI_FINISHPAGE_TEXT "${PAJIC_SETUP_PRODUCT} is installed. Open it from the Start menu whenever you're ready.$\r$\n$\r$\nThank you for choosing Pajić.$\r$\nMade with care in Florida."
  !insertmacro MUI_PAGE_FINISH
!macroend
!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Remove ${PAJIC_SETUP_PRODUCT}"
  !define MUI_WELCOMEPAGE_TEXT "Remove the application from this PC.$\r$\n$\r$\nYour saved creative documents are not part of the application installation.$\r$\n$\r$\nPajić LLC"
  !insertmacro MUI_UNPAGE_WELCOME
!macroend
