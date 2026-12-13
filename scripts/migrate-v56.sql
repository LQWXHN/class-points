-- v5.6 迁移：版本号
UPDATE admin_config SET value='v5.6（2026-12-13）' WHERE key='system_version';
INSERT OR IGNORE INTO admin_config (key, value, updated_at) VALUES ('system_version', 'v5.6（2026-12-13）', 0);
INSERT OR IGNORE INTO admin_config (key, value, updated_at) VALUES ('style_switch_enabled', '1', 0);
INSERT OR IGNORE INTO admin_config (key, value, updated_at) VALUES ('group_stats_enabled', '1', 0);
