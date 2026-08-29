package ws

import (
	"context"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"github.com/bhada/dubstudio/backend/internal/repositories"
)

// MongoMembership answers whether a user may subscribe to a chat's events,
// using the same rule the REST layer enforces.
//
// The socket.io implementation had no equivalent: its join-chat handler joined
// whatever room id it was handed, so any authenticated user could subscribe to
// any conversation's live messages — while GET on the same chat correctly
// returned 403.
func MongoMembership(chats *repositories.ChatRepository) ChatMembership {
	return func(ctx context.Context, chatID, userID string) (bool, error) {
		cid, err := primitive.ObjectIDFromHex(chatID)
		if err != nil {
			return false, nil // a malformed id is a denial, not an error
		}
		uid, err := primitive.ObjectIDFromHex(userID)
		if err != nil {
			return false, nil
		}
		return chats.IsParticipant(ctx, cid, uid)
	}
}
