package views

import (
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/models"
)

// AdminJob is a job with its owner joined in, which is the only thing the
// admin job table needs beyond the raw document.
type AdminJob struct {
	models.Job
	// User shadows the model's UserID in the JSON, matching the populated
	// shape the table was written against. It is nil when the owner has been
	// deleted but their jobs have not yet been swept.
	User *Sender `json:"user"`
}

func NewAdminJob(j *models.Job, owner *models.User) AdminJob {
	v := AdminJob{Job: *j}
	if owner != nil {
		s := NewSender(owner)
		v.User = &s
	}
	return v
}

func NewAdminJobs(list []models.Job, owners map[primitive.ObjectID]*models.User) []AdminJob {
	out := make([]AdminJob, 0, len(list))
	for i := range list {
		out = append(out, NewAdminJob(&list[i], owners[list[i].UserID]))
	}
	return out
}

// AdminSubscription joins the two references the subscriptions table shows.
type AdminSubscription struct {
	models.Subscription
	User *Sender `json:"user"`
	Plan *Plan   `json:"plan"`
}

func NewAdminSubscriptions(list []models.Subscription, users map[primitive.ObjectID]*models.User, plans map[primitive.ObjectID]*models.Plan) []AdminSubscription {
	out := make([]AdminSubscription, 0, len(list))
	for i := range list {
		v := AdminSubscription{Subscription: list[i]}
		if u := users[list[i].UserID]; u != nil {
			s := NewSender(u)
			v.User = &s
		}
		if p := plans[list[i].PlanID]; p != nil {
			rendered := NewPlans([]models.Plan{*p})[0]
			v.Plan = &rendered
		}
		out = append(out, v)
	}
	return out
}

// AdminInvoice is the raw invoice plus its owner.
type AdminInvoice struct {
	models.Invoice
	User *Sender `json:"user"`
}

func NewAdminInvoices(list []models.Invoice, users map[primitive.ObjectID]*models.User) []AdminInvoice {
	out := make([]AdminInvoice, 0, len(list))
	for i := range list {
		v := AdminInvoice{Invoice: list[i]}
		if u := users[list[i].UserID]; u != nil {
			s := NewSender(u)
			v.User = &s
		}
		out = append(out, v)
	}
	return out
}

// Stats is the admin dashboard payload.
type Stats struct {
	TotalUsers         int64            `json:"totalUsers"`
	TotalJobs          int64            `json:"totalJobs"`
	TotalPlans         int64            `json:"totalPlans"`
	TotalSubscriptions int64            `json:"totalSubscriptions"`
	TotalInvoices      int64            `json:"totalInvoices"`
	TotalRevenue       float64          `json:"totalRevenue"`
	JobsByStatus       map[string]int64 `json:"jobsByStatus"`
	RecentUsers        []AdminUser      `json:"recentUsers"`
	RecentJobs         []models.Job     `json:"recentJobs"`
}

// UserDetail is the admin's single-user page: the account plus the context
// needed to act on it.
type UserDetail struct {
	User           AdminUser            `json:"user"`
	Subscription   *models.Subscription `json:"subscription"`
	Plan           *Plan                `json:"plan"`
	JobCount       int64                `json:"jobCount"`
	RecentInvoices []models.Invoice     `json:"recentInvoices"`
}

// Notification is returned as-is; the model's JSON tags already match what the
// bell menu reads. This alias exists so controllers keep importing views for
// every response type rather than reaching for models sometimes.
type Notification = models.Notification
