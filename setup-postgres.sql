-- Drop old table
DROP TABLE IF EXISTS vlan_sms;

-- Create table with CUID as Primary Key
CREATE TABLE vlan_sms (
    id VARCHAR(25) PRIMARY KEY,           -- ← CUID as Primary Key
    vlan_id INTEGER,
    phone_number VARCHAR(20),
    message TEXT,
    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,
    synced_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_vlan_sms_vlan_id ON vlan_sms(vlan_id);
CREATE INDEX idx_vlan_sms_createdat ON vlan_sms("createdAt");

SELECT '✅ Table vlan_sms created with CUID as Primary Key' as status;