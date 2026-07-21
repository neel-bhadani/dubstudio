import { useState, useEffect, useRef, useCallback } from 'react';
import { useTheme } from '../components/shared/ThemeContext';
import { useToast } from '../components/shared/Toast';
import { AppShell } from '../components/layout/AppShell';
import { chatService } from '../services/chatService';
import { getSocket } from '../services/socketService';
import { useIsMobile } from '../hooks/useMediaQuery';
import { captureErrorScreenshot } from '../utils/errorScreenshot';
import ConfirmDialog from '../components/shared/ConfirmDialog';

const ChatPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const isMobile = useIsMobile();
  const [chat, setChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [uploading, setUploading] = useState(false);
  const messagesEndRef = useRef(null);
  const socketRef = useRef(null);
  const fileInputRef = useRef(null);
  const videoInputRef = useRef(null);

  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editInput, setEditInput] = useState('');
  const [menuOpen, setMenuOpen] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const menuRef = useRef(null);
  const editInputRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const initChat = useCallback(async () => {
    try {
      const { chat: c } = await chatService.getOrCreateChat();
      setChat(c);
      const { messages: msgs } = await chatService.getMessages(c._id);
      setMessages(msgs);
      await chatService.markAsRead(c._id);
      setLoading(false);
      setTimeout(scrollToBottom, 100);
    } catch (err) {
      showToast('Failed to load chat', 'error');
      setLoading(false);
    }
  }, [showToast, scrollToBottom]);

  useEffect(() => {
    initChat();
  }, [initChat]);

  useEffect(() => {
    if (!chat) return;

    const socket = getSocket();
    socketRef.current = socket;
    if (!socket) return;

    const joinRoom = () => socket.emit('join-chat', chat._id);
    joinRoom();
    socket.on('connect', joinRoom);

    const handleNewMessage = (msg) => {
      setMessages((prev) => {
        if (prev.some((m) => m._id === msg._id)) return prev;
        return [...prev, msg];
      });
      setTimeout(scrollToBottom, 50);
      chatService.markAsRead(chat._id).catch(() => {});
    };

    const handleTyping = ({ userId }) => {
      setTyping(true);
    };

    const handleStopTyping = ({ userId }) => {
      setTyping(false);
    };

    const handleMessageEdited = (msg) => {
      setMessages((prev) => prev.map((m) => m._id === msg._id ? { ...m, ...msg } : m));
    };

    const handleMessageDeleted = (msg) => {
      setMessages((prev) => prev.map((m) => m._id === msg._id ? { ...m, ...msg } : m));
    };

    socket.on('new-message', handleNewMessage);
    socket.on('user-typing', handleTyping);
    socket.on('user-stop-typing', handleStopTyping);
    socket.on('message-edited', handleMessageEdited);
    socket.on('message-deleted', handleMessageDeleted);

    return () => {
      socket.emit('leave-chat', chat._id);
      socket.off('connect', joinRoom);
      socket.off('new-message', handleNewMessage);
      socket.off('user-typing', handleTyping);
      socket.off('user-stop-typing', handleStopTyping);
      socket.off('message-edited', handleMessageEdited);
      socket.off('message-deleted', handleMessageDeleted);
    };
  }, [chat, scrollToBottom]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(null);
      }
    };
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [menuOpen]);

  useEffect(() => {
    if (editingMsgId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.setSelectionRange(editInputRef.current.value.length, editInputRef.current.value.length);
    }
  }, [editingMsgId]);

  const handleSend = async () => {
    if (!input.trim() || !chat || sending) return;
    const text = input.trim();
    setInput('');
    setSending(true);
    try {
      const { message } = await chatService.sendMessage(chat._id, { type: 'text', content: text });
      if (message) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === message._id)) return prev;
          return [...prev, message];
        });
      }
      setTimeout(scrollToBottom, 50);
    } catch (err) {
      showToast('Failed to send message', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
    if (socketRef.current && chat) {
      socketRef.current.emit('typing', { chatId: chat._id });
      clearTimeout(window.__typingTimeout);
      window.__typingTimeout = setTimeout(() => {
        socketRef.current?.emit('stop-typing', { chatId: chat._id });
      }, 2000);
    }
  };

  const handleFileUpload = async (e, type) => {
    const file = e.target.files?.[0];
    if (!file || !chat) return;

    setUploading(true);
    try {
      const { mediaUrl, mediaType } = await chatService.uploadMedia(file);
      const { message } = await chatService.sendMessage(chat._id, {
        type,
        content: file.name,
        mediaUrl,
        mediaType,
      });
      if (message) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === message._id)) return prev;
          return [...prev, message];
        });
      }
      scrollToBottom();
    } catch (err) {
      showToast('Failed to upload file', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSendScreenshot = async () => {
    try {
      showToast('Capturing screen...', 'info');
      await captureErrorScreenshot('Manual error screenshot');
      showToast('Screenshot sent to admin', 'success');
    } catch {
      showToast('Failed to capture screenshot', 'error');
    }
  };

  const handleStartEdit = (msg) => {
    setEditingMsgId(msg._id);
    setEditInput(msg.content || '');
    setMenuOpen(null);
  };

  const handleCancelEdit = () => {
    setEditingMsgId(null);
    setEditInput('');
  };

  const handleSaveEdit = async (msg) => {
    if (!editInput.trim() || !chat) return;
    try {
      const { message } = await chatService.editMessage(chat._id, msg._id, editInput.trim());
      setMessages((prev) => prev.map((m) => m._id === msg._id ? { ...m, ...message } : m));
      setEditingMsgId(null);
      setEditInput('');
      showToast('Message edited', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to edit message', 'error');
    }
  };

  const handleEditKeyDown = (e, msg) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSaveEdit(msg);
    }
    if (e.key === 'Escape') {
      handleCancelEdit();
    }
  };

  const handleDeleteClick = (msg) => {
    setMenuOpen(null);
    setConfirmDelete(msg);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete || !chat) return;
    const msg = confirmDelete;
    setConfirmDelete(null);
    try {
      const { message } = await chatService.deleteMessage(chat._id, msg._id);
      setMessages((prev) => prev.map((m) => m._id === msg._id ? { ...m, ...message } : m));
      showToast('Message deleted', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to delete message', 'error');
    }
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const isMedia = (msg) => msg.type === 'image' || msg.type === 'video' || msg.type === 'screenshot';

  return (
    <AppShell onLogout={onLogout}>
      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
      <div style={{ maxWidth: 800, height: 'calc(100vh - 48px)', display: 'flex', flexDirection: 'column', margin: '0 auto' }}>
        {/* Header */}
        <div style={{
          background: colors.surface, border: `1px solid ${colors.divider}`,
          borderRadius: '12px 12px 0 0', padding: '14px 20px',
          display: 'flex', alignItems: 'center', gap: 12,
          borderBottom: 'none',
        }}>
          <div style={{
            width: 38, height: 38, borderRadius: '50%',
            background: colors.accentDim, display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: colors.accent, fontWeight: 700, fontSize: 15,
            fontFamily: "'Space Grotesk', sans-serif",
          }}>A</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600, fontSize: 14, color: colors.text }}>Support Admin</div>
            <div style={{ fontSize: 11, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
              {typing ? 'typing...' : 'online'}
            </div>
          </div>
          <button
            onClick={handleSendScreenshot}
            title="Send error screenshot"
            style={{
              padding: '8px 12px', borderRadius: 6, border: `1px solid ${colors.borderStrong}`,
              background: 'transparent', color: colors.textDim, cursor: 'pointer',
              fontFamily: "'JetBrains Mono', monospace", fontSize: 11,
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            Error
          </button>
        </div>

        {/* Messages */}
        <div style={{
          flex: 1, overflowY: 'auto', padding: '16px 20px',
          background: colors.field,
          borderLeft: `1px solid ${colors.divider}`,
          borderRight: `1px solid ${colors.divider}`,
          display: 'flex', flexDirection: 'column', gap: 4,
        }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: colors.textDim, fontSize: 12, fontFamily: "'JetBrains Mono', monospace" }}>
              Loading messages...
            </div>
          ) : messages.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40 }}>
              <div style={{ fontSize: 14, color: colors.text, fontFamily: "'Space Grotesk', sans-serif", marginBottom: 6 }}>
                Chat with Support
              </div>
              <div style={{ fontSize: 12, color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif" }}>
                Send a message or click "Error" to auto-capture and report an issue.
              </div>
            </div>
          ) : (
            messages.map((msg, i) => {
              const isOwn = msg.sender?.role !== 'admin';
              const showAvatar = i === 0 || messages[i - 1]?.sender?._id !== msg.sender?._id;
              const isEditing = editingMsgId === msg._id;
              const isDeleted = msg.deleted;

              return (
                <div key={msg._id} style={{
                  display: 'flex', justifyContent: isOwn ? 'flex-end' : 'flex-start',
                  marginTop: showAvatar ? 12 : 2,
                }}>
                  <div style={{
                    maxWidth: isMedia(msg) ? '75%' : '70%',
                    position: 'relative',
                  }}>

                    {/* Deleted message */}
                    {isDeleted ? (
                      <div style={{
                        padding: '8px 14px',
                        borderRadius: isOwn ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                        background: isOwn ? `${colors.accent}11` : colors.surface,
                        border: `1px dashed ${colors.divider}`,
                        wordBreak: 'break-word',
                      }}>
                        <div style={{
                          fontSize: 12.5,
                          color: colors.textFaint,
                          fontFamily: "'Space Grotesk', sans-serif",
                          fontStyle: 'italic',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                        }}>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                          </svg>
                          This message was deleted
                        </div>
                      </div>
                    ) : isEditing ? (
                      /* Inline edit mode */
                      <div style={{
                        padding: '8px 10px',
                        borderRadius: 12,
                        background: colors.surface,
                        border: `2px solid ${colors.accent}`,
                      }}>
                        <textarea
                          ref={editInputRef}
                          value={editInput}
                          onChange={(e) => setEditInput(e.target.value)}
                          onKeyDown={(e) => handleEditKeyDown(e, msg)}
                          rows={2}
                          style={{
                            width: '100%',
                            padding: '6px 8px',
                            background: colors.field,
                            border: `1px solid ${colors.divider}`,
                            borderRadius: 6,
                            color: colors.text,
                            fontFamily: "'Space Grotesk', sans-serif",
                            fontSize: 13.5,
                            outline: 'none',
                            resize: 'vertical',
                            lineHeight: 1.4,
                          }}
                        />
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginTop: 6,
                        }}>
                          <span style={{
                            fontSize: 9.5,
                            color: colors.textFaint,
                            fontFamily: "'JetBrains Mono', monospace",
                          }}>Enter to save  ·  Esc to cancel</span>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              onClick={handleCancelEdit}
                              style={{
                                padding: '4px 10px', borderRadius: 4,
                                border: `1px solid ${colors.divider}`,
                                background: 'transparent',
                                color: colors.textDim, fontSize: 11,
                                cursor: 'pointer',
                                fontFamily: "'JetBrains Mono', monospace",
                              }}
                            >Cancel</button>
                            <button
                              onClick={() => handleSaveEdit(msg)}
                              disabled={!editInput.trim()}
                              style={{
                                padding: '4px 10px', borderRadius: 4,
                                border: 'none',
                                background: editInput.trim() ? colors.accent : colors.elevated,
                                color: editInput.trim() ? '#06070A' : colors.textDim,
                                fontSize: 11, cursor: editInput.trim() ? 'pointer' : 'default',
                                fontFamily: "'JetBrains Mono', monospace",
                                fontWeight: 500,
                              }}
                            >Save</button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Normal message bubble */
                      <div style={{
                        padding: isMedia(msg) ? '6px' : '10px 14px',
                        borderRadius: isOwn ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                        background: isOwn ? colors.accent : colors.surface,
                        color: isOwn ? '#06070A' : colors.text,
                        border: isOwn ? 'none' : `1px solid ${colors.divider}`,
                        wordBreak: 'break-word',
                      }}>
                        {msg.type === 'screenshot' && msg.screenshotData && (
                          <div style={{ position: 'relative', marginBottom: 6 }}>
                            <img src={msg.screenshotData} alt="Error screenshot" style={{
                              width: '100%', borderRadius: 8, border: `1px solid ${colors.borderStrong}`,
                            }} />
                            <a
                              href={msg.screenshotData}
                              download={`screenshot-${Date.now()}.png`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                position: 'absolute', top: 6, right: 6,
                                width: 28, height: 28, borderRadius: 6,
                                background: 'rgba(0,0,0,0.6)', display: 'flex',
                                alignItems: 'center', justifyContent: 'center',
                                color: '#fff', textDecoration: 'none',
                              }}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                <polyline points="7 10 12 15 17 10" />
                                <line x1="12" y1="15" x2="12" y2="3" />
                              </svg>
                            </a>
                            {msg.errorContext && (
                              <div style={{ fontSize: 10.5, marginTop: 4, opacity: 0.8, fontFamily: "'JetBrains Mono', monospace" }}>
                                {msg.errorContext}
                              </div>
                            )}
                          </div>
                        )}
                        {msg.type === 'image' && msg.mediaUrl && (
                          <div style={{ position: 'relative', marginBottom: 4 }}>
                            <img src={msg.mediaUrl.startsWith('http') ? msg.mediaUrl : `http://localhost:5000${msg.mediaUrl}`} alt="Shared image" style={{
                              width: '100%', borderRadius: 8,
                            }} />
                            <a
                              href={msg.mediaUrl.startsWith('http') ? msg.mediaUrl : `http://localhost:5000${msg.mediaUrl}`}
                              download={msg.content || 'image'}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                position: 'absolute', top: 6, right: 6,
                                width: 28, height: 28, borderRadius: 6,
                                background: 'rgba(0,0,0,0.6)', display: 'flex',
                                alignItems: 'center', justifyContent: 'center',
                                color: '#fff', textDecoration: 'none',
                              }}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                <polyline points="7 10 12 15 17 10" />
                                <line x1="12" y1="15" x2="12" y2="3" />
                              </svg>
                            </a>
                          </div>
                        )}
                        {msg.type === 'video' && msg.mediaUrl && (
                          <div style={{ position: 'relative', marginBottom: 4 }}>
                            <video src={msg.mediaUrl.startsWith('http') ? msg.mediaUrl : `http://localhost:5000${msg.mediaUrl}`} controls style={{
                              width: '100%', borderRadius: 8, maxHeight: 300,
                            }} />
                            <a
                              href={msg.mediaUrl.startsWith('http') ? msg.mediaUrl : `http://localhost:5000${msg.mediaUrl}`}
                              download={msg.content || 'video'}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                position: 'absolute', top: 6, right: 6,
                                width: 28, height: 28, borderRadius: 6,
                                background: 'rgba(0,0,0,0.6)', display: 'flex',
                                alignItems: 'center', justifyContent: 'center',
                                color: '#fff', textDecoration: 'none',
                              }}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                <polyline points="7 10 12 15 17 10" />
                                <line x1="12" y1="15" x2="12" y2="3" />
                              </svg>
                            </a>
                          </div>
                        )}
                        {msg.content && (
                          <div style={{ fontSize: 13.5, fontFamily: "'Space Grotesk', sans-serif", lineHeight: 1.5 }}>
                            {msg.content}
                          </div>
                        )}
                        <div style={{
                          fontSize: 10, marginTop: 4, textAlign: 'right',
                          color: isOwn ? 'rgba(6,7,10,0.5)' : colors.textFaint,
                          fontFamily: "'JetBrains Mono', monospace",
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'flex-end',
                          gap: 4,
                        }}>
                          {msg.edited && <span style={{ fontStyle: 'italic' }}>edited</span>}
                          {formatTime(msg.createdAt)}
                        </div>
                      </div>
                    )}

                    {/* Three-dot menu for own non-deleted, non-editing text messages */}
                    {isOwn && !isDeleted && !isEditing && msg.type === 'text' && (
                      <div style={{
                        position: 'absolute',
                        top: 4,
                        ...(isOwn ? { left: -28 } : { right: -28 }),
                      }}>
                        <button
                          onClick={() => setMenuOpen(menuOpen === msg._id ? null : msg._id)}
                          style={{
                            width: 22, height: 22,
                            borderRadius: 4,
                            border: 'none',
                            background: menuOpen === msg._id ? colors.elevated : 'transparent',
                            color: colors.textFaint,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            transition: 'background 0.15s, color 0.15s',
                            padding: 0,
                          }}
                          onMouseEnter={(e) => { e.currentTarget.style.color = colors.textDim; e.currentTarget.style.background = colors.elevated; }}
                          onMouseLeave={(e) => { if (menuOpen !== msg._id) { e.currentTarget.style.color = colors.textFaint; e.currentTarget.style.background = 'transparent'; } }}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                            <circle cx="12" cy="5" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="19" r="1.5" />
                          </svg>
                        </button>

                        {/* Dropdown menu */}
                        {menuOpen === msg._id && (
                          <div
                            ref={menuRef}
                            style={{
                              position: 'absolute',
                              top: 24,
                              ...(isOwn ? { left: 0 } : { right: 0 }),
                              background: colors.surface,
                              border: `1px solid ${colors.divider}`,
                              borderRadius: 8,
                              padding: '4px',
                              minWidth: 120,
                              zIndex: 100,
                              boxShadow: `0 8px 24px rgba(0,0,0,0.4)`,
                              animation: 'fadeIn 0.12s ease',
                            }}
                          >
                            <button
                              onClick={() => handleStartEdit(msg)}
                              style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '7px 10px',
                                borderRadius: 5,
                                border: 'none',
                                background: 'transparent',
                                color: colors.text,
                                fontSize: 12.5,
                                cursor: 'pointer',
                                fontFamily: "'Space Grotesk', sans-serif",
                                textAlign: 'left',
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = colors.field; }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                              </svg>
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteClick(msg)}
                              style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '7px 10px',
                                borderRadius: 5,
                                border: 'none',
                                background: 'transparent',
                                color: colors.error,
                                fontSize: 12.5,
                                cursor: 'pointer',
                                fontFamily: "'Space Grotesk', sans-serif",
                                textAlign: 'left',
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,77,77,0.08)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                              </svg>
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div style={{
          background: colors.surface, border: `1px solid ${colors.divider}`,
          borderRadius: '0 0 12px 12px', padding: '12px 16px',
          borderTop: `1px solid ${colors.divider}`,
        }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleFileUpload(e, 'image')}
              style={{ display: 'none' }}
            />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              onChange={(e) => handleFileUpload(e, 'video')}
              style={{ display: 'none' }}
            />
            <button onClick={() => fileInputRef.current?.click()} title="Send image" style={{
              width: 36, height: 36, borderRadius: 8, border: `1px solid ${colors.divider}`,
              background: 'transparent', color: colors.textDim, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </button>
            <button onClick={() => videoInputRef.current?.click()} title="Send video" style={{
              width: 36, height: 36, borderRadius: 8, border: `1px solid ${colors.divider}`,
              background: 'transparent', color: colors.textDim, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <polygon points="23 7 16 12 23 17 23 7" />
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
              </svg>
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={uploading ? 'Uploading...' : 'Type a message...'}
              disabled={uploading || sending}
              style={{
                flex: 1, padding: '10px 14px', background: colors.field,
                border: `1px solid ${colors.divider}`, borderRadius: 10,
                color: colors.text, fontFamily: "'Space Grotesk', sans-serif",
                fontSize: 13.5, outline: 'none', resize: 'none',
              }}
            />
            <button onClick={handleSend} disabled={!input.trim() || sending || uploading} style={{
              width: 40, height: 40, borderRadius: 10,
              background: input.trim() && !sending ? colors.accent : colors.surface,
              border: 'none', cursor: input.trim() && !sending ? 'pointer' : 'default',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: input.trim() && !sending ? '#06070A' : colors.textFaint,
              flexShrink: 0, transition: 'background 0.15s',
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete message"
        message="Are you sure you want to delete this message? This cannot be undone."
        confirmLabel="Delete"
        danger
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </AppShell>
  );
};

export default ChatPage;
