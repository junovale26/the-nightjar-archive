import { listPublicRelationships } from "./routes/publicRelationships";

interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  BACKUPS: R2Bucket;
}

const ACCESS_ISSUER =
  "https://tiny-silence-7bfe.cloudflareaccess.com";

const ACCESS_AUDIENCE =
  "ef3527c2aa580b66962501a9b3aa0b841ff0249d0925442172a665a99e3b549a";

interface AccessJwk extends JsonWebKey {
  kid?: string;
}

interface AccessJwks {
  keys: AccessJwk[];
}

interface AccessClaims {
  iss?: string;
  aud?: string | string[];
  exp?: number;
  nbf?: number;
  email?: string;
}
