export default function Avatar({ username, avatarUrl, size = 40, onClick, uploading = false }) {
  const initials = (username ?? '?').slice(0, 2).toUpperCase()

  return (
    <div
      className="avatar-wrap"
      style={{ width: size, height: size, fontSize: size * 0.36, cursor: onClick ? 'pointer' : 'default' }}
      onClick={onClick}
    >
      {avatarUrl
        ? <img src={avatarUrl} alt={username} className="avatar-img" />
        : <div className="avatar-initials">{initials}</div>
      }
      {uploading && <div className="avatar-uploading"><div className="spinner-sm" /></div>}
      {onClick && !uploading && <div className="avatar-edit-overlay">📷</div>}
    </div>
  )
}
