// Кастомний діалог підтвердження (заміна нативного confirm()).
// Патерн як в адмін-проєктах: await useConfirm().confirm({ message }) → Promise<boolean>.
type ConfirmOptions = {
  title?: string
  message: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
}

type ConfirmState = ConfirmOptions & { open: boolean }

// resolver живе на рівні модуля — діалог викликається лише на клієнті (по кліку).
let resolver: ((v: boolean) => void) | null = null

export const useConfirm = () => {
  const state = useState<ConfirmState>('confirm', () => ({
    open: false, title: '', message: '', confirmText: 'OK', cancelText: 'Cancel', danger: true,
  }))

  function confirm(opts: ConfirmOptions): Promise<boolean> {
    state.value = {
      open: true,
      title: opts.title ?? '',
      message: opts.message,
      confirmText: opts.confirmText ?? 'OK',
      cancelText: opts.cancelText ?? 'Cancel',
      danger: opts.danger ?? true,
    }
    return new Promise<boolean>((res) => { resolver = res })
  }

  function resolve(value: boolean) {
    state.value = { ...state.value, open: false }
    resolver?.(value)
    resolver = null
  }

  return { state, confirm, resolve }
}
