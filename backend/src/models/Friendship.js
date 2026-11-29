import mongoose from "mongoose";

/*
 * Une amitié relie deux utilisateurs. Elle naît « pending » (invitation
 * envoyée par `requester` à `recipient`) puis devient « accepted » quand le
 * destinataire accepte. Supprimer le document annule, refuse ou retire l'ami.
 */
const schema = new mongoose.Schema(
  {
    requester: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["pending", "accepted"], default: "pending" },
  },
  { timestamps: true },
);

// Une même invitation ne peut exister qu'une fois dans le même sens.
schema.index({ requester: 1, recipient: 1 }, { unique: true });
schema.index({ recipient: 1, status: 1 });

// On ne peut pas s'inviter soi-même.
schema.pre("validate", function () {
  if (this.requester && this.recipient && this.requester.equals(this.recipient)) {
    this.invalidate("recipient", "Impossible de s'inviter soi-même");
  }
});

export const Friendship = mongoose.model("Friendship", schema);
