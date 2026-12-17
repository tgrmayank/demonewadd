/* Security changes ask twice. Returns true only if the person confirms both times.
   confirm = useConfirm() from components/ui */
export const confirmTwice = async (confirm, { title, text, ok = 'Yes, continue', danger = false }) => {
  if (!(await confirm({ title, text, ok, danger }))) return false
  return confirm({ title: 'Confirm once more', text: 'This is a security change. ' + (text || title), ok: 'Yes, I am sure', danger })
}
