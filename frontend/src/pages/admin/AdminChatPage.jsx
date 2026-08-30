import { useState, useEffect, useRef, useCallback } from 'react';
import { useTheme } from '../../components/shared/ThemeContext';
import { useToast } from '../../components/shared/Toast';
import { AdminShell } from '../../components/layout/AdminShell';
import { chatService } from '../../services/chatService';
import { getSocket } from '../../services/socketService';
import { useIsMobile } from '../../hooks/useMediaQuery';

const AdminChatPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const isMobile = useIsMobile();
  const [chats, setChats] = useState([]);
  const [selectedChat, setSelectedChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState({});
  const messagesEndRef = useRef(null);
  const socketRef = useRef(null);
  const fileInputRef = useRef(null);
  const videoInputRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const fetchChats = useCallback(async () => {
    try {
      const { chats: c } = await chatService.getAdminChats();
      setChats(c);
      setLoading(false);
    } catch {
      showToast('Failed to load chats', 'error');
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchChats(); }, [fetchChats]);

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;
    if (!socket) return;

    const handleNewMessage = (msg) => {
      setMessages((prev) => {
        if (prev.some((m) => m._id === msg._id)) return prev;
        return [...prev, msg];
      });
      setTimeout(scrollToBottom, 50);
      fetchChats();
    };

    const handleTyping = ({ userId, chatId }) => {
      setTypingUsers((prev) => ({ ...prev, [chatId]: userId }));
    };

    const handleStopTyping = ({ chatId }) => {
      setTypingUsers((prev) => {
        const next = { ...prev };
        delete next[chatId];
        return next;
      });
    };

    socket.on('new-message', handleNewMessage);
    socket.on('user-typing', handleTyping);
    socket.on('user-stop-typing', handleStopTyping);

    return () => {
      socket.off('new-message', handleNewMessage);
      socket.off('user-typing', handleTyping);
      socket.off('user-stop-typing', handleStopTyping);
    };
  }, [fetchChats, scrollToBottom]);

  const selectChat = async (chat) => {
    if (selectedChat?._id === chat._id) return;
    if (socketRef.current && selectedChat) {
      socketRef.current.emit('leave-chat', selectedChat._id);
    }
    setSelectedChat(chat);
    try {
      const { messages: msgs } = await chatService.getMessages(chat._id);
      setMessages(msgs);
      await chatService.markAsRead(chat._id);
      setTimeout(scrollToBottom, 100);
      if (socketRef.current) {
        socketRef.current.emit('join-chat', chat._id);
      }
    } catch {
      showToast('Failed to load messages', 'error');
    }
  };

  const handleSend = async () => {
    if (!input.trim() || !selectedChat || sending) return;
    const text = input.trim();
    setInput('');
    setSending(true);
    try {
      const { message } = await chatService.sendMessage(selectedChat._id, { type: 'text', content: text });
      if (message) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === message._id)) return prev;
          return [...prev, message];
        });
      }
      setTimeout(scrollToBottom, 50);
    } catch {
      showToast('Failed to send', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileUpload = async (e, type) => {
    const file = e.target.files?.[0];
    if (!file || !selectedChat) return;
    try {
      const { mediaUrl, mediaType } = await chatService.uploadMedia(file);
      const { message } = await chatService.sendMessage(selectedChat._id, { type, content: file.name, mediaUrl, mediaType });
      if (message) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === message._id)) return prev;
          return [...prev, message];
        });
      }
      scrollToBottom();
    } catch {
      showToast('Upload failed', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleClose = async (chatId) => {
    try {
      await chatService.closeChat(chatId);
      showToast('Chat closed', 'success');
      fetchChats();
      if (selectedChat?._id === chatId) setSelectedChat(null);
    } catch {
      showToast('Failed to close chat', 'error');
    }
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now - d;
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'now';
    if (diffMins < 60) return `${diffMins}m`;
    const diffHrs = Math.floor(diffMins / 60);
    if (diffHrs < 24) return `${diffHrs}h`;
    return d.toLocaleDateString();
  };

  return (
    <AdminShell onLogout={onLogout}>
      <div style={{ maxWidth: 1200, margin: '0 auto', height: 'calc(100vh - 48px)' }}>
        <div style={{ display: 'flex', height: '100%', background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 12, overflow: 'hidden' }}>
          {/* Chat list */}
          <div style={{
            width: isMobile ? (selectedChat ? 0 : '100%') : 340,
            flexShrink: 0,
            borderRight: `1px solid ${colors.divider}`,
            display: 'flex', flexDirection: 'column',
            overflow: 'hidden',
          }}>
            <div style={{ padding: '16px 18px', borderBottom: `1px solid ${colors.divider}` }}>
              <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600, fontSize: 16, margin: 0, color: colors.text }}>Support Chats</h2>
              <div style={{ fontSize: 11, color: colors.textDim, marginTop: 2, fontFamily: "'JetBrains Mono', monospace" }}>
                {chats.filter((c) => c.status === 'open').length} open conversations
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto' }}>
              {loading ? (
                <div style={{ padding: 24, textAlign: 'center', color: colors.textDim, fontSize: 12, fontFamily: "'JetBrains Mono', monospace" }}>Loading...</div>
              ) : chats.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: colors.textDim, fontSize: 13 }}>No chats yet</div>
              ) : (
                chats.map((chat) => {
                  const user = chat.user;
                  const isSelected = selectedChat?._id === chat._id;
                  const lastMsg = chat.lastMessage;
                  const unread = chat.unreadCount || 0;

                  return (
                    <div
                      key={chat._id}
                      onClick={() => selectChat(chat)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 12,
                        padding: '12px 18px', cursor: 'pointer',
                        background: isSelected ? `${colors.accent}10` : 'transparent',
                        borderBottom: `1px solid ${colors.divider}`,
                        transition: 'background 0.15s',
                      }}
                      onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
                      onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                    >
                      <div style={{
                        width: 40, height: 40, borderRadius: '50%',
                        background: colors.elevated, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: colors.accent, fontWeight: 600, fontSize: 14, flexShrink: 0,
                        fontFamily: "'Space Grotesk', sans-serif",
                      }}>
                        {user?.first_name?.[0] || '?'}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 13, color: colors.text }}>
                            {user ? `${user.first_name} ${user.last_name}` : 'Unknown'}
                          </span>
                          <span style={{ fontSize: 10, color: colors.textFaint, fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>
                            {formatTime(chat.lastMessageAt)}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                          <span style={{ fontSize: 12, color: colors.textDim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 180, fontFamily: "'Space Grotesk', sans-serif" }}>
                            {lastMsg?.content || (lastMsg?.type === 'screenshot' ? '📸 Screenshot' : 'No messages')}
                          </span>
                          {unread > 0 && (
                            <span style={{
                              background: colors.accent, color: '#06070A',
                              fontSize: 10, fontWeight: 600, borderRadius: 10,
                              padding: '2px 6px', minWidth: 18, textAlign: 'center',
                              fontFamily: "'JetBrains Mono', monospace", flexShrink: 0,
                            }}>{unread}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Chat area */}
          <div style={{
            flex: 1, display: 'flex', flexDirection: 'column',
            minWidth: 0,
          }}>
            {!selectedChat ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.textDim, fontSize: 14, fontFamily: "'Space Grotesk', sans-serif" }}>
                Select a conversation to start messaging
              </div>
            ) : (
              <>
                {/* Chat header */}
                <div style={{
                  padding: '12px 20px', borderBottom: `1px solid ${colors.divider}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{
                      width: 34, height: 34, borderRadius: '50%',
                      background: colors.elevated, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: colors.accent, fontWeight: 600, fontSize: 13,
                      fontFamily: "'Space Grotesk', sans-serif",
                    }}>
                      {selectedChat.user?.first_name?.[0] || '?'}
                    </div>
                    <div>
                      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 13, color: colors.text }}>
                        {selectedChat.user ? `${selectedChat.user.first_name} ${selectedChat.user.last_name}` : 'Unknown'}
                      </div>
                      <div style={{ fontSize: 10.5, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                        {selectedChat.user?.email}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {selectedChat.status === 'open' && (
                      <button onClick={() => handleClose(selectedChat._id)} style={{
                        fontSize: 10.5, padding: '6px 12px', borderRadius: 5,
                        border: `1px solid ${colors.error}`, background: 'transparent',
                        color: colors.error, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace",
                      }}>Close Chat</button>
                    )}
                  </div>
                </div>

                {/* Messages */}
                <div style={{
                  flex: 1, overflowY: 'auto', padding: '16px 20px',
                  background: colors.field,
                  display: 'flex', flexDirection: 'column', gap: 4,
                }}>
                  {messages.map((msg, i) => {
                    const isOwn = msg.sender?.role === 'admin';
                    const showAvatar = i === 0 || messages[i - 1]?.sender?._id !== msg.sender?._id;

                    return (
                      <div key={msg._id} style={{
                        display: 'flex', justifyContent: isOwn ? 'flex-end' : 'flex-start',
                        marginTop: showAvatar ? 12 : 2,
                      }}>
                        <div style={{ maxWidth: '70%' }}>
                          {showAvatar && !isOwn && (
                            <div style={{ fontSize: 10, color: colors.textDim, marginBottom: 3, fontFamily: "'JetBrains Mono', monospace", paddingLeft: 4 }}>
                              {msg.sender?.first_name || 'User'}
                            </div>
                          )}
                          <div style={{
                            padding: msg.type === 'screenshot' || msg.type === 'image' || msg.type === 'video' ? '6px' : '10px 14px',
                            borderRadius: isOwn ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                            background: isOwn ? colors.accent : colors.surface,
                            color: isOwn ? '#06070A' : colors.text,
                            border: isOwn ? 'none' : `1px solid ${colors.divider}`,
                            wordBreak: 'break-word',
                          }}>
                            {msg.type === 'screenshot' && msg.screenshotData && (
                              <div style={{ position: 'relative', marginBottom: 6 }}>
                                <img src={msg.screenshotData} alt="Error screenshot" style={{ width: '100%', borderRadius: 8, border: `1px solid ${colors.borderStrong}` }} />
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
                                  <div style={{ fontSize: 10, marginTop: 4, opacity: 0.8, fontFamily: "'JetBrains Mono', monospace" }}>{msg.errorContext}</div>
                                )}
                              </div>
                            )}
                            {msg.type === 'image' && msg.mediaUrl && (
                              <div style={{ position: 'relative', marginBottom: 4 }}>
                                <img src={msg.mediaUrl.startsWith('http') ? msg.mediaUrl : `http://localhost:5000${msg.mediaUrl}`} alt="Image" style={{ width: '100%', borderRadius: 8 }} />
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
                                <video src={msg.mediaUrl.startsWith('http') ? msg.mediaUrl : `http://localhost:5000${msg.mediaUrl}`} controls style={{ width: '100%', borderRadius: 8, maxHeight: 300 }} />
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
                              <div style={{ fontSize: 13.5, fontFamily: "'Space Grotesk', sans-serif", lineHeight: 1.5 }}>{msg.content}</div>
                            )}
                            <div style={{ fontSize: 10, marginTop: 4, textAlign: 'right', color: isOwn ? 'rgba(6,7,10,0.5)' : colors.textFaint, fontFamily: "'JetBrains Mono', monospace" }}>
                              {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input */}
                <div style={{ padding: '12px 16px', borderTop: `1px solid ${colors.divider}`, display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'image')} style={{ display: 'none' }} />
                  <input ref={videoInputRef} type="file" accept="video/*" onChange={(e) => handleFileUpload(e, 'video')} style={{ display: 'none' }} />
                  <button onClick={() => fileInputRef.current?.click()} title="Send image" style={{ width: 36, height: 36, borderRadius: 8, border: `1px solid ${colors.divider}`, background: 'transparent', color: colors.textDim, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
                    </svg>
                  </button>
                  <button onClick={() => videoInputRef.current?.click()} title="Send video" style={{ width: 36, height: 36, borderRadius: 8, border: `1px solid ${colors.divider}`, background: 'transparent', color: colors.textDim, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <polygon points="23 7 16 12 23 17 23 7" /><rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                    </svg>
                  </button>
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={selectedChat.status === 'closed' ? 'Chat is closed' : 'Reply to user...'}
                    disabled={selectedChat.status === 'closed' || sending}
                    style={{
                      flex: 1, padding: '10px 14px', background: colors.field,
                      border: `1px solid ${colors.divider}`, borderRadius: 10,
                      color: colors.text, fontFamily: "'Space Grotesk', sans-serif",
                      fontSize: 13.5, outline: 'none', opacity: selectedChat.status === 'closed' ? 0.5 : 1,
                    }}
                  />
                  <button onClick={handleSend} disabled={!input.trim() || sending || selectedChat.status === 'closed'} style={{
                    width: 40, height: 40, borderRadius: 10,
                    background: input.trim() && !sending ? colors.accent : colors.surface,
                    border: 'none', cursor: input.trim() && !sending ? 'pointer' : 'default',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: input.trim() && !sending ? '#06070A' : colors.textFaint, flexShrink: 0,
                  }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </AdminShell>
  );
};

export default AdminChatPage;
