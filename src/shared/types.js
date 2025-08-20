"use strict";
/**
 * Shared data model interfaces for the Nightscout Desktop Client
 * These interfaces define the structure of glucose entries, treatments, and application settings
 * Used by both main and renderer processes
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SyncStatus = void 0;
/**
 * Sync Status enumeration
 * Requirements: 6.2 - Sync status tracking
 */
var SyncStatus;
(function (SyncStatus) {
    SyncStatus["IDLE"] = "IDLE";
    SyncStatus["SYNCING"] = "SYNCING";
    SyncStatus["OFFLINE"] = "OFFLINE";
    SyncStatus["ERROR"] = "ERROR";
})(SyncStatus || (exports.SyncStatus = SyncStatus = {}));
//# sourceMappingURL=types.js.map