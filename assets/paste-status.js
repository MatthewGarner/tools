/* The status line after File > Paste source, as a pure function of what is known. `warnings` is how many the tool's
   list holds; `listVisible` whether that list is on screen (a closed source rail hides it); `canOpen` whether the page
   has a control called for the source, so the line can tell the person to open it; `unread` and `name` say the
   document was mostly not read as this tool's syntax. */
export function pasteStatus({lines, warnings = 0, listVisible = true, canOpen = false, unread = false, name = ''}){
  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  return `Source replaced (${plural(lines, 'line')}).` +
    (unread ? ` The tool did not read most of it as ${name} syntax.` : '') +
    ' Undo restores the earlier source.' +
    (warnings ? ` ${plural(warnings, 'warning')}${listVisible || !canOpen ? '.' : ': open the source to read them.'}` : '');
}
