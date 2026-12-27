import { randomBytes, createHash } from "node:crypto";
import {
  Router,
  type Request,
  type Response,
  type RequestHandler,
} from "express";
import { localDemo, config } from "./config";
import { Session, User } from "./db";
export const api = Router();
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const hashToken = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export async function issue(userId: string, authVersion = 0) {
  const token = randomBytes(32).toString("hex");
  await Session.create({
    digest: hashToken(token),
    userId,
    authVersion,
    expiresAt: new Date(Date.now() + 86400000),
  });
  return { token };
}
const cookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: config.NODE_ENV === "production",
  path: "/api/v1",
};
export async function signedIn(
  req: Request,
  res: Response,
  user: { id: string; authVersion: number },
  status: number,
) {
  const { token } = await issue(user.id, user.authVersion);
  if (req.get("X-Cro-Web") !== "1") return res.status(status).json({ token });
  // A tab stores only a public selector. The secret never enters the JS response.
  const selector = randomBytes(12).toString("hex");
  res.cookie("cro_" + selector, token, { ...cookieOptions, maxAge: 86400000 });
  return res.status(status).json({ selector });
}
export function clearWebSession(req: Request, res: Response) {
  const selector = req.get("X-Cro-Session");
  if (selector && /^[0-9a-f]{24}$/.test(selector))
    res.clearCookie("cro_" + selector, cookieOptions);
}
function cookieToken(req: Request) {
  const selector = req.get("X-Cro-Session");
  if (!selector || !/^([a-f0-9]{24})$/.test(selector)) return;
  const prefix = "cro_" + selector + "=";
  const value = req
    .get("cookie")
    ?.split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(prefix))
    ?.slice(prefix.length);
  return value && /^[a-f0-9]{64}$/.test(value) ? value : undefined;
}
export const auth: RequestHandler = async (req, res, next) => {
  const token =
    req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] ??
    cookieToken(req);
  const session =
    token &&
    (await Session.findOne({
      digest: hashToken(token),
      expiresAt: { $gt: new Date() },
    }));
  const user = session && (await User.findById(session.userId).select("-hash"));
  if (
    !user ||
    !session ||
    user.authVersion !== session.authVersion ||
    (!localDemo && user.email.endsWith("@demo.test"))
  )
    throw new Problem(401, "AUTH");
  res.locals.uid = user.id;
  res.locals.user = user;
  res.locals.sid = session.id;
  next();
};
