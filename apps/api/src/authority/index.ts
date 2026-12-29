export {
  API_ENDPOINT_CLASSIFICATION,
  LOCKED_SERVER_EVENT_HTTP_PATHS,
  type ClassifiedEndpointSpec,
  type EndpointAuthorityClass,
} from "./EndpointClassification.js";
export type {
  IAuthoritativeGameplaySink,
  VerifiedDungeonCompletionInput,
  VerifiedDungeonWaveClearInput,
  VerifiedEnemyKillInput,
  VerifiedEnemyKillResult,
  VerifiedLootGrantInput,
  VerifiedNpcInteractionInput,
} from "./IAuthoritativeGameplaySink.js";
export { ServerGameplayAuthorityService } from "./ServerGameplayAuthorityService.js";
export {
  assertTrustedServerContext,
  createTrustedServerContext,
  type TrustedServerContext,
  type TrustedServerSource,
} from "./TrustedServerContext.js";
