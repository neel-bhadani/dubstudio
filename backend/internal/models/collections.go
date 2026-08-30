// Package models holds the domain entities and the rules that belong to an
// entity in isolation. Nothing here talks to Mongo, to HTTP, or to another
// layer — persistence lives in repositories, orchestration in services.
package models

// Collection names, in one place so a repository can never invent its own.
//
// Note that Job lives in "episodes": the Node model declared
// `collection: 'episodes'` explicitly, and renaming it here would silently
// orphan every existing job.
const (
	ColUsers         = "users"
	ColJobs          = "episodes"
	ColPlans         = "plans"
	ColSubscriptions = "subscriptions"
	ColInvoices      = "invoices"
	ColVoices        = "voices"
	ColLanguages     = "languages"
	ColNotifications = "notifications"
	ColChats         = "chats"
	ColMessages      = "messages"
	// Written by the worker, read by the API — the only collection where the
	// Python side is the author.
	ColWorkers = "workers"
)
