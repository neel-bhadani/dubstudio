// Package mailer sends the two transactional emails the app has: email
// verification and password reset.
//
// It degrades rather than fails. The Node version fell back to an Ethereal
// test account, which meant a misconfigured production deploy silently posted
// real verification codes to a third-party inbox. Here, an unconfigured or
// failing SMTP server logs the link and code locally and reports success to
// the caller — signup still works, and the operator can read the code out of
// the logs.
package mailer

import (
	"fmt"
	"log"
	"net/smtp"
	"strings"
)

type Config struct {
	Host      string
	Port      int
	Username  string
	Password  string
	From      string
	ClientURL string
}

type Mailer struct{ cfg Config }

func New(cfg Config) *Mailer {
	if cfg.From == "" {
		cfg.From = "DubStudio <no-reply@dubstudio.io>"
	}
	return &Mailer{cfg: cfg}
}

// Configured reports whether a real SMTP server is available.
func (m *Mailer) Configured() bool {
	return m.cfg.Host != "" && m.cfg.Username != "" && m.cfg.Password != ""
}

// VerifyURL and ResetURL are the links the frontend routes handle.
func (m *Mailer) VerifyURL(rawToken string) string {
	return fmt.Sprintf("%s/email-verified?token=%s", m.clientURL(), rawToken)
}

func (m *Mailer) ResetURL(rawToken string) string {
	return fmt.Sprintf("%s/reset-password?token=%s", m.clientURL(), rawToken)
}

func (m *Mailer) clientURL() string {
	if m.cfg.ClientURL == "" {
		return "http://localhost:3000"
	}
	return strings.TrimRight(m.cfg.ClientURL, "/")
}

// SendVerification emails the verification link and code.
func (m *Mailer) SendVerification(to, firstName, rawToken, code string) {
	url := m.VerifyURL(rawToken)
	log.Printf("email verification for %s — url=%s code=%s (expires in 15m)", to, url, code)
	m.send(to, "Verify Your Email — DubStudio", verificationHTML(firstName, url, code))
}

// SendPasswordReset emails the reset link.
func (m *Mailer) SendPasswordReset(to, rawToken string) {
	url := m.ResetURL(rawToken)
	log.Printf("password reset for %s — url=%s (expires in 1h)", to, url)
	m.send(to, "Reset Your Password — DubStudio", resetHTML(url))
}

// send never returns an error: the link is already in the log above, and a
// dead SMTP server must not turn a successful signup into a 500.
func (m *Mailer) send(to, subject, html string) {
	if !m.Configured() {
		log.Printf("SMTP not configured; %q not sent to %s (details logged above)", subject, to)
		return
	}

	msg := strings.Join([]string{
		"From: " + m.cfg.From,
		"To: " + to,
		"Subject: " + subject,
		"MIME-Version: 1.0",
		`Content-Type: text/html; charset="utf-8"`,
		"",
		html,
	}, "\r\n")

	addr := fmt.Sprintf("%s:%d", m.cfg.Host, m.cfg.Port)
	auth := smtp.PlainAuth("", m.cfg.Username, m.cfg.Password, m.cfg.Host)
	if err := smtp.SendMail(addr, auth, m.cfg.Username, []string{to}, []byte(msg)); err != nil {
		log.Printf("SMTP send failed for %s (details logged above): %v", to, err)
	}
}
