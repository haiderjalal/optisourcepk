-- ============================================================================
-- Retail app: offline changes, sync log
--
-- Changes made offline are queued on the device and sent one at a time. Each
-- queued change carries a client-made id (op_id). This table records every
-- change the server has finished, so a retry after a dropped connection gets
-- the stored result instead of writing the change twice.
--
-- Flow, per change (run by the app's sync route, never by the browser):
--   1. claim_sync_operation  → 'claimed' (go ahead), 'done' (return stored
--                              result) or 'in_progress' (an earlier attempt
--                              may be half-finished: a person must check).
--   2. the change itself      → the existing functions and tables.
--   3. finish_sync_operation  → store the result, or release_sync_operation
--                              when the change failed for a reason that a
--                              retry may fix.
--
-- Run after 0001 and 0002. No policies and no direct grants: only these
-- security definer functions read or write the log.
-- ============================================================================

create table retail.sync_operations (
  op_id uuid primary key,
  user_id uuid not null default auth.uid(),
  kind text not null check (kind in ('create_order', 'add_payment', 'set_status', 'add_expense', 'adjust_stock')),
  status text not null check (status in ('in_progress', 'done')),
  result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table retail.sync_operations enable row level security;
revoke all on retail.sync_operations from public, anon, authenticated;

create function retail.claim_sync_operation(p_op uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_row retail.sync_operations;
begin
  perform retail.require_staff();

  insert into retail.sync_operations (op_id, kind, status)
  values (p_op, p_kind, 'in_progress')
  on conflict (op_id) do nothing;
  if found then
    return jsonb_build_object('state', 'claimed');
  end if;

  select * into v_row from retail.sync_operations where op_id = p_op;
  if v_row.status = 'done' then
    return jsonb_build_object('state', 'done', 'result', v_row.result);
  end if;
  return jsonb_build_object('state', 'in_progress');
end $$;

create function retail.finish_sync_operation(p_op uuid, p_result jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform retail.require_staff();
  update retail.sync_operations
     set status = 'done', result = p_result, updated_at = now()
   where op_id = p_op and status = 'in_progress';
end $$;

-- Only an unfinished claim can be released. A finished one keeps its result.
create function retail.release_sync_operation(p_op uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform retail.require_staff();
  delete from retail.sync_operations where op_id = p_op and status = 'in_progress';
end $$;

revoke execute on function retail.claim_sync_operation(uuid, text), retail.finish_sync_operation(uuid, jsonb),
  retail.release_sync_operation(uuid) from public, anon;
grant execute on function retail.claim_sync_operation(uuid, text), retail.finish_sync_operation(uuid, jsonb),
  retail.release_sync_operation(uuid) to authenticated;
