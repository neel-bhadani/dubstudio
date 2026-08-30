package services

import (
	"context"
	"log"
	"strings"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/apierr"
	"github.com/bhada/dubstudio/backend/internal/models"
	"github.com/bhada/dubstudio/backend/internal/platform/hash"
	"github.com/bhada/dubstudio/backend/internal/platform/storage"
	"github.com/bhada/dubstudio/backend/internal/repositories"
	"github.com/bhada/dubstudio/backend/internal/views"
)

const (
	AdminPageSize = 20
	AdminMaxPage  = 100
	recentLimit   = 5
)

type AdminService struct {
	repos *repositories.Set
	store *storage.Store
}

func NewAdminService(r *repositories.Set, s *storage.Store) *AdminService {
	return &AdminService{repos: r, store: s}
}

// ── Dashboard ───────────────────────────────────────────────────────────

func (s *AdminService) Stats(ctx context.Context) (*views.Stats, error) {
	users, err := s.repos.Users.Count(ctx)
	if err != nil {
		return nil, internalErr("Could not load stats.", err)
	}
	jobs, err := s.repos.Jobs.Count(ctx)
	if err != nil {
		return nil, internalErr("Could not load stats.", err)
	}
	plans, err := s.repos.Plans.Count(ctx)
	if err != nil {
		return nil, internalErr("Could not load stats.", err)
	}
	subs, err := s.repos.Subscriptions.Count(ctx)
	if err != nil {
		return nil, internalErr("Could not load stats.", err)
	}
	invoices, err := s.repos.Invoices.Count(ctx)
	if err != nil {
		return nil, internalErr("Could not load stats.", err)
	}
	revenue, err := s.repos.Invoices.PaidRevenue(ctx)
	if err != nil {
		return nil, internalErr("Could not load stats.", err)
	}
	byStatus, err := s.repos.Jobs.CountByStatus(ctx)
	if err != nil {
		return nil, internalErr("Could not load stats.", err)
	}
	recentUsers, err := s.repos.Users.Recent(ctx, recentLimit)
	if err != nil {
		return nil, internalErr("Could not load stats.", err)
	}
	recentJobs, err := s.repos.Jobs.Recent(ctx, recentLimit)
	if err != nil {
		return nil, internalErr("Could not load stats.", err)
	}

	return &views.Stats{
		TotalUsers: users, TotalJobs: jobs, TotalPlans: plans,
		TotalSubscriptions: subs, TotalInvoices: invoices,
		TotalRevenue: revenue, JobsByStatus: byStatus,
		RecentUsers: views.NewAdminUsers(recentUsers), RecentJobs: recentJobs,
	}, nil
}

// ── Users ───────────────────────────────────────────────────────────────

type UserList struct {
	Users []views.AdminUser `json:"users"`
	views.Paged
}

func (s *AdminService) ListUsers(ctx context.Context, search string, page repositories.Page) (*UserList, error) {
	page = page.Normalize(AdminPageSize, AdminMaxPage)
	list, total, err := s.repos.Users.List(ctx, strings.TrimSpace(search), page)
	if err != nil {
		return nil, internalErr("Could not load users.", err)
	}
	return &UserList{
		Users: views.NewAdminUsers(list),
		Paged: views.Paged{Total: total, Page: page.Number, Pages: page.Pages(total)},
	}, nil
}

func (s *AdminService) User(ctx context.Context, id primitive.ObjectID) (*views.UserDetail, error) {
	user, err := s.repos.Users.ByID(ctx, id)
	if err != nil {
		return nil, wrap(err, "User not found.")
	}

	detail := &views.UserDetail{User: views.NewAdminUser(user)}

	// The next three are context, not the resource: a user with no
	// subscription or invoices is a perfectly good answer, so a missing row
	// leaves the field nil rather than failing the request.
	if sub, err := s.repos.Subscriptions.ByUser(ctx, id); err == nil {
		detail.Subscription = sub
		if plan, err := s.repos.Plans.ByID(ctx, sub.PlanID); err == nil {
			rendered := views.NewPlans([]models.Plan{*plan})[0]
			detail.Plan = &rendered
		}
	}
	if count, err := s.repos.Jobs.CountForUser(ctx, id); err == nil {
		detail.JobCount = count
	}
	invoices, err := s.repos.Invoices.RecentForUser(ctx, id, recentLimit)
	if err != nil {
		return nil, internalErr("Could not load the user.", err)
	}
	detail.RecentInvoices = invoices

	return detail, nil
}

type AdminUserInput struct {
	FirstName *string
	LastName  *string
	Username  *string
	Email     *string
	Role      *string
}

func (s *AdminService) UpdateUser(ctx context.Context, id primitive.ObjectID, in AdminUserInput) (*views.AdminUser, error) {
	set := bson.M{}
	username, email := "", ""

	if in.FirstName != nil {
		set["first_name"] = strings.TrimSpace(*in.FirstName)
	}
	if in.LastName != nil {
		set["last_name"] = strings.TrimSpace(*in.LastName)
	}
	if in.Username != nil {
		username = strings.TrimSpace(*in.Username)
		set["username"] = username
	}
	if in.Email != nil {
		email = normalizeEmail(*in.Email)
		set["email"] = email
	}
	if in.Role != nil {
		role := strings.TrimSpace(*in.Role)
		if role != models.RoleUser && role != models.RoleAdmin {
			return nil, apierr.BadRequest("Role must be 'user' or 'admin'.")
		}
		set["role"] = role
	}
	if len(set) == 0 {
		return nil, apierr.BadRequest("No valid fields to update.")
	}

	if username != "" || email != "" {
		taken, err := s.repos.Users.TakenBy(ctx, id, username, email)
		if err != nil {
			return nil, internalErr("Could not check that email and username.", err)
		}
		if taken {
			return nil, apierr.Conflict("Username or email already in use.")
		}
	}

	user, err := s.repos.Users.Update(ctx, id, set)
	if err != nil {
		return nil, wrap(err, "User not found.")
	}
	v := views.NewAdminUser(user)
	return &v, nil
}

// ToggleRole promotes a user to admin or demotes them back.
func (s *AdminService) ToggleRole(ctx context.Context, id primitive.ObjectID) (*views.AdminUser, error) {
	user, err := s.repos.Users.ByID(ctx, id)
	if err != nil {
		return nil, wrap(err, "User not found.")
	}

	next := models.RoleAdmin
	if user.IsAdmin() {
		next = models.RoleUser
	}
	updated, err := s.repos.Users.Update(ctx, id, bson.M{"role": next})
	if err != nil {
		return nil, wrap(err, "User not found.")
	}
	v := views.NewAdminUser(updated)
	return &v, nil
}

func (s *AdminService) ResetUserPassword(ctx context.Context, id primitive.ObjectID, password string) error {
	if len(password) < minPassword {
		return apierr.BadRequest("Password must be at least 6 characters.")
	}
	if _, err := s.repos.Users.ByID(ctx, id); err != nil {
		return wrap(err, "User not found.")
	}
	hashed, err := hash.Password(password)
	if err != nil {
		return internalErr("Could not reset the password.", err)
	}
	return internalErr("Could not reset the password.", s.repos.Users.SetPassword(ctx, id, hashed))
}

// DeleteUser removes an account and everything attached to it. The purge is
// supplied by the caller so this service doesn't need to know about job
// workspaces or billing records.
func (s *AdminService) DeleteUser(ctx context.Context, id primitive.ObjectID, purge func(context.Context, primitive.ObjectID)) error {
	if err := s.repos.Users.Delete(ctx, id); err != nil {
		return wrap(err, "User not found.")
	}
	if purge != nil {
		purge(ctx, id)
	}
	return nil
}

// ── Jobs ────────────────────────────────────────────────────────────────

type JobList struct {
	Jobs []views.AdminJob `json:"jobs"`
	views.Paged
}

func (s *AdminService) ListJobs(ctx context.Context, search, status string, page repositories.Page) (*JobList, error) {
	page = page.Normalize(AdminPageSize, AdminMaxPage)
	list, total, err := s.repos.Jobs.ListAll(ctx, strings.TrimSpace(search), strings.TrimSpace(status), page)
	if err != nil {
		return nil, internalErr("Could not load jobs.", err)
	}

	owners, err := s.ownersOf(ctx, list)
	if err != nil {
		return nil, internalErr("Could not load jobs.", err)
	}
	return &JobList{
		Jobs:  views.NewAdminJobs(list, owners),
		Paged: views.Paged{Total: total, Page: page.Number, Pages: page.Pages(total)},
	}, nil
}

func (s *AdminService) Job(ctx context.Context, id primitive.ObjectID) (*views.AdminJob, error) {
	job, err := s.repos.Jobs.ByID(ctx, id)
	if err != nil {
		return nil, wrap(err, "Job not found.")
	}
	owner, _ := s.repos.Users.ByID(ctx, job.UserID)
	v := views.NewAdminJob(job, owner)
	return &v, nil
}

type AdminJobInput struct {
	Status       *string
	Title        *string
	ShowName     *string
	Language     *string
	VoiceProfile *string
}

func (s *AdminService) UpdateJob(ctx context.Context, id primitive.ObjectID, in AdminJobInput) (*views.AdminJob, error) {
	set := bson.M{}
	if in.Status != nil {
		status := strings.TrimSpace(*in.Status)
		switch status {
		case models.JobQueued, models.JobRunning, models.JobComplete, models.JobFailed:
			set["status"] = status
		default:
			return nil, apierr.BadRequest("Status must be queued, running, complete or failed.")
		}
	}
	if in.Title != nil {
		set["title"] = strings.TrimSpace(*in.Title)
	}
	if in.ShowName != nil {
		set["showName"] = strings.TrimSpace(*in.ShowName)
	}
	if in.Language != nil {
		set["language"] = normalizeCode(*in.Language)
	}
	if in.VoiceProfile != nil {
		set["voiceProfile"] = strings.TrimSpace(*in.VoiceProfile)
	}
	if len(set) == 0 {
		return nil, apierr.BadRequest("No valid fields to update.")
	}

	job, err := s.repos.Jobs.Update(ctx, id, set)
	if err != nil {
		return nil, wrap(err, "Job not found.")
	}
	owner, _ := s.repos.Users.ByID(ctx, job.UserID)
	v := views.NewAdminJob(job, owner)
	return &v, nil
}

// DeleteJob removes the record and its workspace, in that order: if the
// database delete fails there is nothing to clean up, whereas the reverse
// would leave a job pointing at files that no longer exist.
func (s *AdminService) DeleteJob(ctx context.Context, id primitive.ObjectID) error {
	if err := s.repos.Jobs.Delete(ctx, id); err != nil {
		return wrap(err, "Job not found.")
	}
	if err := s.store.RemoveJobDir(id.Hex()); err != nil {
		log.Printf("job %s: workspace cleanup failed: %v", id.Hex(), err)
	}
	return nil
}

// ── Plans ───────────────────────────────────────────────────────────────

func (s *AdminService) ListPlans(ctx context.Context) ([]models.Plan, error) {
	plans, err := s.repos.Plans.List(ctx)
	return plans, internalErr("Could not load plans.", err)
}

func (s *AdminService) Plan(ctx context.Context, id primitive.ObjectID) (*models.Plan, error) {
	plan, err := s.repos.Plans.ByID(ctx, id)
	return plan, wrap(err, "Plan not found.")
}

func (s *AdminService) CreatePlan(ctx context.Context, plan *models.Plan) error {
	plan.Key = strings.TrimSpace(plan.Key)
	plan.Name = strings.TrimSpace(plan.Name)
	if plan.Key == "" || plan.Name == "" {
		return apierr.BadRequest("Plan key and name are required.")
	}
	if plan.Features == nil {
		plan.Features = []string{}
	}

	if err := s.repos.Plans.Create(ctx, plan); err != nil {
		// The unique index on key is what actually prevents duplicates; a
		// pre-check would still lose a concurrent race.
		return wrap(err, "Plan not found.")
	}
	return nil
}

func (s *AdminService) UpdatePlan(ctx context.Context, id primitive.ObjectID, set bson.M) (*models.Plan, error) {
	if len(set) == 0 {
		return nil, apierr.BadRequest("No valid fields to update.")
	}
	plan, err := s.repos.Plans.Update(ctx, id, set)
	return plan, wrap(err, "Plan not found.")
}

func (s *AdminService) DeletePlan(ctx context.Context, id primitive.ObjectID) error {
	return wrap(s.repos.Plans.Delete(ctx, id), "Plan not found.")
}

// ── Subscriptions & invoices ────────────────────────────────────────────

type SubscriptionList struct {
	Subscriptions []views.AdminSubscription `json:"subscriptions"`
	views.Paged
}

func (s *AdminService) ListSubscriptions(ctx context.Context, page repositories.Page) (*SubscriptionList, error) {
	page = page.Normalize(AdminPageSize, AdminMaxPage)
	list, total, err := s.repos.Subscriptions.List(ctx, page)
	if err != nil {
		return nil, internalErr("Could not load subscriptions.", err)
	}

	userIDs := map[primitive.ObjectID]bool{}
	planIDs := map[primitive.ObjectID]bool{}
	for _, sub := range list {
		userIDs[sub.UserID] = true
		planIDs[sub.PlanID] = true
	}

	users, err := s.usersByID(ctx, keys(userIDs))
	if err != nil {
		return nil, internalErr("Could not load subscriptions.", err)
	}
	// Plans are few, so one list and a local index beats a query per id.
	allPlans, err := s.repos.Plans.List(ctx)
	if err != nil {
		return nil, internalErr("Could not load subscriptions.", err)
	}
	plans := map[primitive.ObjectID]*models.Plan{}
	for i := range allPlans {
		plans[allPlans[i].ID] = &allPlans[i]
	}

	return &SubscriptionList{
		Subscriptions: views.NewAdminSubscriptions(list, users, plans),
		Paged:         views.Paged{Total: total, Page: page.Number, Pages: page.Pages(total)},
	}, nil
}

type AdminSubscriptionInput struct {
	Status                *string
	CancelAtPeriodEnd     *bool
	CreditsUsedThisCycle  *int
	CreditsLimitThisCycle *int
}

func (s *AdminService) UpdateSubscription(ctx context.Context, id primitive.ObjectID, in AdminSubscriptionInput) (*models.Subscription, error) {
	set := bson.M{}
	if in.Status != nil {
		status := strings.TrimSpace(*in.Status)
		switch status {
		case models.SubActive, models.SubPastDue, models.SubCanceled, models.SubTrialing:
			set["status"] = status
		default:
			return nil, apierr.BadRequest("Status must be active, past_due, canceled or trialing.")
		}
	}
	if in.CancelAtPeriodEnd != nil {
		set["cancelAtPeriodEnd"] = *in.CancelAtPeriodEnd
	}
	if in.CreditsUsedThisCycle != nil {
		if *in.CreditsUsedThisCycle < 0 {
			return nil, apierr.BadRequest("Credits used cannot be negative.")
		}
		set["creditsUsedThisCycle"] = *in.CreditsUsedThisCycle
	}
	if in.CreditsLimitThisCycle != nil {
		if *in.CreditsLimitThisCycle < 0 {
			return nil, apierr.BadRequest("Credit limit cannot be negative.")
		}
		set["creditsLimitThisCycle"] = *in.CreditsLimitThisCycle
	}
	if len(set) == 0 {
		return nil, apierr.BadRequest("No valid fields to update.")
	}

	sub, err := s.repos.Subscriptions.Update(ctx, id, set)
	return sub, wrap(err, "Subscription not found.")
}

type InvoiceList struct {
	Invoices []views.AdminInvoice `json:"invoices"`
	views.Paged
}

func (s *AdminService) ListInvoices(ctx context.Context, page repositories.Page) (*InvoiceList, error) {
	page = page.Normalize(AdminPageSize, AdminMaxPage)
	list, total, err := s.repos.Invoices.List(ctx, page)
	if err != nil {
		return nil, internalErr("Could not load invoices.", err)
	}

	ids := map[primitive.ObjectID]bool{}
	for _, inv := range list {
		ids[inv.UserID] = true
	}
	users, err := s.usersByID(ctx, keys(ids))
	if err != nil {
		return nil, internalErr("Could not load invoices.", err)
	}

	return &InvoiceList{
		Invoices: views.NewAdminInvoices(list, users),
		Paged:    views.Paged{Total: total, Page: page.Number, Pages: page.Pages(total)},
	}, nil
}

// ── Voices ──────────────────────────────────────────────────────────────

func (s *AdminService) ListVoices(ctx context.Context) ([]models.Voice, error) {
	voices, err := s.repos.Voices.ListAll(ctx)
	return voices, internalErr("Could not load voices.", err)
}

// CreateVoice registers a stock voice: no owner, so it is visible to everyone.
func (s *AdminService) CreateVoice(ctx context.Context, in VoiceInput, cloned bool) (*models.Voice, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apierr.BadRequest("Name is required.")
	}
	provider := strings.TrimSpace(in.Provider)
	if provider == "" {
		provider = defaultVoiceProvider
	}

	voice := &models.Voice{
		Name: name, Meta: strings.TrimSpace(in.Meta), Provider: provider,
		Cloned: cloned, UserID: nil, IsActive: true,
	}
	if id := strings.TrimSpace(in.ProviderVoiceID); id != "" {
		voice.ProviderVoiceID = &id
	}
	if err := s.repos.Voices.Create(ctx, voice); err != nil {
		return nil, internalErr("Could not create the voice.", err)
	}
	return voice, nil
}

func (s *AdminService) ToggleVoice(ctx context.Context, id primitive.ObjectID) (*models.Voice, error) {
	voice, err := s.repos.Voices.ToggleActive(ctx, id)
	return voice, wrap(err, "Voice not found.")
}

func (s *AdminService) DeleteVoice(ctx context.Context, id primitive.ObjectID) error {
	return wrap(s.repos.Voices.Delete(ctx, id), "Voice not found.")
}

// ── helpers ─────────────────────────────────────────────────────────────

func (s *AdminService) ownersOf(ctx context.Context, jobs []models.Job) (map[primitive.ObjectID]*models.User, error) {
	ids := map[primitive.ObjectID]bool{}
	for _, j := range jobs {
		ids[j.UserID] = true
	}
	return s.usersByID(ctx, keys(ids))
}

func (s *AdminService) usersByID(ctx context.Context, ids []primitive.ObjectID) (map[primitive.ObjectID]*models.User, error) {
	out := map[primitive.ObjectID]*models.User{}
	if len(ids) == 0 {
		return out, nil
	}
	users, err := s.repos.Users.ByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	for i := range users {
		out[users[i].ID] = &users[i]
	}
	return out, nil
}
