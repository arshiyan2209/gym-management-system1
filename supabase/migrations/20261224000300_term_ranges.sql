create extension if not exists btree_gist with schema extensions;

-- Adjacent renewals are legal. Overlapping active ranges are not.
alter table gym_private.memberships add constraint membership_no_overlap
  exclude using gist (
    gym_id with =, branch_id with =, member_id with =,
    daterange(start_date,end_date,'[)') with &&
  ) where (cancelled_at is null);
