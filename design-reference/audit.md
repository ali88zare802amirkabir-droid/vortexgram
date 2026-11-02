# Group/Channel/User Info & Settings Audit

## Screens in group-settings.js
1. buildInfoPage (line 450) - Group/Channel info
2. buildMembersSearchPage (line 774) - Members search
3. buildEditPage (line 818) - Edit group/channel
4. buildTypePage (line 1074) - Group type
5. buildPermissionsPage (line 1178) - Permissions
6. buildRestrictPage (line 1287) - Restrict member
7. buildAdminsPage (line 1370) - Administrators
8. buildAdminRightsPage (line 1460) - Admin rights
9. buildMembersPage (line 1520) - Members
10. buildAddMembersPage (line 1567) - Add members
11. buildMemberPickerPage (line 1655) - Member picker
12. buildInviteLinksPage (line 1690) - Invite links
13. buildInviteCreatePage (line 1750) - Create invite link
14. buildInviteDetailPage (line 1829) - Invite link detail
15. buildReactionsPage (line 1861) - Reactions
16. buildLogPage (line 1925) - Recent actions
17. buildDiscussionPage (line 1962) - Discussion
18. buildJoinRequestsPage (line 1997) - Join requests
19. buildBlockedPage (line 2037) - Blocked
20. buildNotifPage (line 2067) - Notifications

## Old CSS violations found
- backdrop-filter: lines 36, 37, 107, 108, 280, 281, 602, 603
- box-shadow: lines 39, 189, 208, 420, 764, 824, 925, 984, 986
- gradient: line 726
- font-weight 600: lines 118, 218, 376, 587, 776, 831, 854, 967
- font-weight 700: line 188
- blur: lines 36, 37, 107, 108, 280, 281, 602, 603

## Action needed
Replace all glass/blur/gradient/shadow CSS with flat Telegram primitives.
Font weights 600/700 → 500.