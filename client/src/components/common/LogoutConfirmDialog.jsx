import { useEffect, useRef } from 'react'

export default function LogoutConfirmDialog({ isOpen, onCancel, onConfirm }) {
  const dialogRef = useRef(null)
  const cancelButtonRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return undefined

    if (isOpen && !dialog.open) {
      dialog.showModal()
      cancelButtonRef.current?.focus()
    } else if (!isOpen && dialog.open) {
      dialog.close()
    }

    return () => {
      if (dialog.open) dialog.close()
    }
  }, [isOpen])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="logout-dialog-title"
      aria-describedby="logout-dialog-message"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border-0 bg-white p-0 shadow-2xl backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <div className="p-6">
        <h2 id="logout-dialog-title" className="text-lg font-bold text-gray-900 mb-2">
          Konfirmasi Logout
        </h2>
        <p id="logout-dialog-message" className="text-sm text-gray-600 mb-6">
          Apakah Anda yakin ingin keluar dari akun?
        </p>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onCancel}
            className="btn-secondary text-sm px-4 py-2"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="btn-danger text-sm px-4 py-2"
          >
            Ya, Logout
          </button>
        </div>
      </div>
    </dialog>
  )
}
