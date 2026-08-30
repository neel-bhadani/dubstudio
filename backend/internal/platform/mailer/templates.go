package mailer

import "html/template"

// Templates are parsed once at init. html/template escapes interpolated
// values, which matters because a display name reaches the verification mail
// straight from user input.
var (
	verificationTmpl = template.Must(template.New("verify").Parse(verificationSource))
	resetTmpl        = template.Must(template.New("reset").Parse(resetSource))
)

func verificationHTML(firstName, url, code string) string {
	if firstName == "" {
		firstName = "there"
	}
	return render(verificationTmpl, map[string]string{"Name": firstName, "URL": url, "Code": code})
}

func resetHTML(url string) string {
	return render(resetTmpl, map[string]string{"URL": url})
}

func render(t *template.Template, data any) string {
	var sb stringBuilder
	if err := t.Execute(&sb, data); err != nil {
		return ""
	}
	return sb.String()
}

type stringBuilder struct{ b []byte }

func (s *stringBuilder) Write(p []byte) (int, error) { s.b = append(s.b, p...); return len(p), nil }
func (s *stringBuilder) String() string              { return string(s.b) }

const shell = `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#06070A;font-family:'Space Grotesk',Helvetica,Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#06070A;padding:40px 20px;"><tr><td align="center">
<table width="480" cellpadding="0" cellspacing="0" style="background:#0F1114;border-radius:16px;border:1px solid rgba(255,255,255,0.08);">
<tr><td style="padding:32px 32px 0;text-align:center;">
  <div style="display:inline-block;width:48px;height:48px;border-radius:10px;background:#00E6C3;line-height:48px;font-weight:700;color:#06070A;font-size:20px;">D</div>
  <div style="margin-top:12px;font-size:13px;font-weight:700;color:#EDEEF0;">DUB<span style="color:#00E6C3">//</span>STUDIO</div>
</td></tr>`

const shellEnd = `<tr><td style="padding:28px 32px 32px;text-align:center;">
  <p style="margin:0;font-size:12px;color:rgba(237,238,240,0.3);line-height:1.6;">
    If you didn't request this, you can safely ignore this email.<br>
    Need help? <a href="mailto:support@dubstudio.io" style="color:#00E6C3;text-decoration:none;">support@dubstudio.io</a>
  </p>
</td></tr></table></td></tr></table></body></html>`

const verificationSource = shell + `
<tr><td style="padding:28px 32px 0;">
  <h1 style="margin:0 0 8px;font-size:22px;font-weight:600;color:#EDEEF0;text-align:center;">Verify Your Email</h1>
  <p style="margin:0 0 24px;font-size:14px;color:rgba(237,238,240,0.55);text-align:center;line-height:1.5;">
    Hi {{.Name}}, thanks for signing up for DubStudio. Please verify your email address to get started.
  </p>
  <div style="text-align:center;margin-bottom:28px;">
    <a href="{{.URL}}" style="display:inline-block;padding:14px 36px;background:#00E6C3;color:#06070A;text-decoration:none;border-radius:10px;font-weight:600;font-size:14px;">Verify Email Address</a>
  </div>
  <div style="padding:24px 0 0;text-align:center;border-top:1px solid rgba(255,255,255,0.08);">
    <p style="margin:0 0 12px;font-size:13px;color:rgba(237,238,240,0.55);">Or use this verification code:</p>
    <div style="display:inline-block;padding:14px 32px;background:rgba(0,230,195,0.08);border:1px solid rgba(0,230,195,0.2);border-radius:10px;">
      <span style="font-family:monospace;font-size:28px;font-weight:700;color:#00E6C3;letter-spacing:0.15em;">{{.Code}}</span>
    </div>
    <p style="margin:16px 0 0;font-size:12px;color:rgba(237,238,240,0.3);">This code expires in 15 minutes.</p>
  </div>
</td></tr>` + shellEnd

const resetSource = shell + `
<tr><td style="padding:28px 32px 0;">
  <h1 style="margin:0 0 8px;font-size:22px;font-weight:600;color:#EDEEF0;text-align:center;">Reset Your Password</h1>
  <p style="margin:0 0 24px;font-size:14px;color:rgba(237,238,240,0.55);text-align:center;line-height:1.5;">
    Click the button below to set a new password.
  </p>
  <div style="text-align:center;margin-bottom:16px;">
    <a href="{{.URL}}" style="display:inline-block;padding:14px 36px;background:#00E6C3;color:#06070A;text-decoration:none;border-radius:10px;font-weight:600;font-size:14px;">Reset Password</a>
  </div>
  <p style="margin:0;font-size:12px;color:rgba(237,238,240,0.3);text-align:center;">This link expires in 1 hour.</p>
</td></tr>` + shellEnd
