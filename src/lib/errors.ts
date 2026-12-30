/** Client-safe error types (no server-only imports). */
/** An expected problem whose message is written for the person using the site. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

export class AuthError extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
    this.name = "AuthError";
  }
}
