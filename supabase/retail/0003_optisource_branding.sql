-- ============================================================================
-- Retail app: OptiSource PK branding
--
-- Sets the shop name shown in the retail app, the sidebar and the invoices.
-- Changes only the default name ("My Optics") and leaves any name the owner
-- has already typed in Settings. Run once, after 0001 and 0002.
-- ============================================================================

update retail.settings
   set shop_name = 'OptiSource PK'
 where id = true
   and shop_name = 'My Optics';
