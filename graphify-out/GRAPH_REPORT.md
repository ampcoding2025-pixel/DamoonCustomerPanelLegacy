# Graph Report - Damoon Customer Panel

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1648 nodes · 4994 edges · 77 communities (65 shown, 12 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 86 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Workspace snapshot based on commit: `cc9a5048`
- This snapshot includes uncommitted source changes. Regeneration steps are in [the handover guide](../docs/HANDOVER.md).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 61
- Community 63
- Community 64
- Community 65
- Community 66
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73

## God Nodes (most connected - your core abstractions)
1. `IsUsableDidarId()` - 72 edges
2. `HttpError` - 58 edges
3. `CreateDeveloperRoutes()` - 50 edges
4. `ToEnglishDigits()` - 43 edges
5. `loadSettings()` - 37 edges
6. `AsyncHandler()` - 35 edges
7. `express` - 33 edges
8. `CreateAuthRoutes()` - 30 edges
9. `RegisterRequestRoutes()` - 30 edges
10. `IsDidarTrue()` - 30 edges

## Surprising Connections (you probably didn't know these)
- `main()` --indirect_call--> `FormatDidarValue()`  [INFERRED]
  scripts/check-customer-invoices.ts → src/utils/didar-view.ts
- `main()` --indirect_call--> `ExposeUser()`  [INFERRED]
  scripts/check-customer-invoices.ts → src/middleware/auth.ts
- `main()` --calls--> `CreatePanelRoutes()`  [EXTRACTED]
  scripts/check-customer-invoices.ts → src/routes/modules/panel.routes.ts
- `main()` --calls--> `ListPurchaseRequests()`  [EXTRACTED]
  scripts/check-customer-invoices.ts → src/utils/purchase-request.ts
- `iso()` --calls--> `ParseJalaliDate()`  [EXTRACTED]
  scripts/check-customer-payments.ts → src/utils/customer-payments.ts

## Import Cycles
- None detected.

## Communities (77 total, 12 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (68): express, CustomerMessage(), GetErrorMessage(), GetErrorStatus(), BodyString(), BodyValue(), WantsJson(), AsyncHandler() (+60 more)

### Community 1 - "Community 1"
Cohesion: 0.08
Nodes (66): ParseHttpUrl(), CreateSettingsRoutes(), SaveApiKeyPost(), DEBUG_SECTIONS, DebugSectionFlags, DebugSectionId, EmptyDebugSectionFlags(), IsDebugSectionId() (+58 more)

### Community 2 - "Community 2"
Cohesion: 0.07
Nodes (67): applyContactAddress(), asDealRow(), asPipeline(), cloneRow(), CONTACT_SEARCH_CRITERIA, contactPayloadFromRecord(), DEAL_SAVE_SKIP, DEAL_SEARCH_PATHS (+59 more)

### Community 3 - "Community 3"
Cohesion: 0.07
Nodes (58): multer, PurchaseRequest, AddDidarDealNoteWithFiles(), ToDidarView(), FindCatalogItems(), MatchDidarProducts(), AssertPurchaseFile(), FormatPurchaseAttachmentsForDidar() (+50 more)

### Community 4 - "Community 4"
Cohesion: 0.08
Nodes (49): SMS_KINDS, SMS_STATUSES, SmsKind, SmsLog, SmsLogAttrs, SmsLogDocument, SmsLogModel, SmsLogSchema (+41 more)

### Community 5 - "Community 5"
Cohesion: 0.09
Nodes (44): ApiReply, COLUMN_LABELS, COLUMNS, load(), render(), renderDecision(), showStatus(), valueAt() (+36 more)

### Community 6 - "Community 6"
Cohesion: 0.08
Nodes (39): ag-grid-community, ag-grid-react, react, react-dom, CATALOG_ITEM_PREFIX, setOpen(), autoMount(), CartCell() (+31 more)

### Community 7 - "Community 7"
Cohesion: 0.11
Nodes (35): DEVELOPER_PAGES, HomePathFor(), Initials(), ItemsFor(), NAV_GROUPS, NAV_ITEMS, NavGroup, NavGroupsFor() (+27 more)

### Community 8 - "Community 8"
Cohesion: 0.10
Nodes (33): AccessBadge(), AccessCard(), autoMount(), BaleChatIdCard(), ContactAction(), CopyField(), CUSTOMER_HEADER_KEYS, DetailsButton() (+25 more)

### Community 9 - "Community 9"
Cohesion: 0.09
Nodes (34): AUTO_SYNC_STEPS, AutoSyncStepId, AutoSyncStepResult, RunAutoSyncStep(), stepAt(), COMPANY_HIDDEN_FIELDS, CreateDeveloperRoutes(), CompanyEmployee (+26 more)

### Community 10 - "Community 10"
Cohesion: 0.05
Nodes (37): allowScripts, esbuild@0.28.2, @parcel/watcher@2.5.1, author, bugs, url, description, engines (+29 more)

### Community 11 - "Community 11"
Cohesion: 0.10
Nodes (33): AppCache, AppCacheModel, AppCacheRecord, AppCacheSchema, activeDay, assertSafeKey(), CacheDay(), CacheGet() (+25 more)

### Community 12 - "Community 12"
Cohesion: 0.14
Nodes (37): BuildNoteBody(), ResolveNoteTypeId(), SaveDidarDealNote(), IsSameCacheDay(), LoadDealWorkspace(), pipelineTitle(), DidarPipelineTitle(), DidarStageTitle() (+29 more)

### Community 13 - "Community 13"
Cohesion: 0.12
Nodes (34): asObject(), dealItemsFrom(), DetailFields(), DIDAR_VALUE_LABELS, DidarLabels, DidarProfile(), expertCard(), FIELD_GROUPS (+26 more)

### Community 14 - "Community 14"
Cohesion: 0.16
Nodes (32): asRecord(), clipLoginId(), CustomerAccessFromRecord(), CustomerAccountForm, customerIdPrefix(), customerLoginEmail(), EnsureCustomerAccess(), EnsureCustomerCredentialsForIds() (+24 more)

### Community 15 - "Community 15"
Cohesion: 0.18
Nodes (32): IsDidarActive(), asRecord(), cleanContact(), EnsureExpertAccess(), EnsureExpertCredentialsForIds(), escapeRegex(), ExpertAccessFromRecord(), ExpertBaleChatId() (+24 more)

### Community 16 - "Community 16"
Cohesion: 0.09
Nodes (28): bad, deals, iso(), ok, CustomerPayment, CustomerPaymentAttrs, CustomerPaymentDocument, CustomerPaymentModel (+20 more)

### Community 17 - "Community 17"
Cohesion: 0.16
Nodes (25): CART_CHANGED, CartAddControl(), CartItem, CartMetaLine(), CartStorageKey(), ClearCart(), FaNumber(), ParseQty() (+17 more)

### Community 18 - "Community 18"
Cohesion: 0.11
Nodes (30): BaleApiResponse, BaleChat, BaleContact, BaleInlineKeyboardMarkup, BaleMessagePayload, BaleReplyKeyboardMarkup, BaleReplyKeyboardRemove, BaleReplyMarkup (+22 more)

### Community 19 - "Community 19"
Cohesion: 0.08
Nodes (18): WireCatalogPage(), BaleApiResponse, BaleHistoryFilters, BaleMessageItem, BaleUserItem, BaleUsersFilters, debugEnabled(), DidarSyncStatus (+10 more)

### Community 20 - "Community 20"
Cohesion: 0.14
Nodes (25): DetailState, CustomerPanelAccess, DidarActivityFile, DidarActivityResult, DidarActivityWithFilesResult, DidarDealItemView, DidarDealPresentation, DidarDetailField (+17 more)

### Community 21 - "Community 21"
Cohesion: 0.11
Nodes (27): BaleMessage, BaleMessageAttrs, BaleMessageDocument, BaleMessageModel, BaleMessageSchema, ApplyBaleNameAnswer(), BaleIncomingContact, BaleIncomingProfile (+19 more)

### Community 22 - "Community 22"
Cohesion: 0.10
Nodes (26): buildCatalog(), CachedWorkbook, CATALOG_ITEM_PREFIX, CATALOG_ROOT, CatalogCell, CatalogColumn, CatalogGroup, CatalogOrderItem (+18 more)

### Community 23 - "Community 23"
Cohesion: 0.12
Nodes (19): DisconnectMongo(), SeedDeveloper(), SeedPanelSettings(), DidarDeal, DidarDealDocument, DidarDealModel, DidarDealSchema, ROLES (+11 more)

### Community 24 - "Community 24"
Cohesion: 0.14
Nodes (24): main(), AttachRequestProformas(), BuildCustomerReports(), CategoryShare, CurrencyShare, currencyShares(), CustomerInsights, CustomerPaymentView (+16 more)

### Community 25 - "Community 25"
Cohesion: 0.18
Nodes (21): HttpError, IsRecord(), AttachDidarActivityFiles(), RequireKey(), AssertOk(), DidarNetworkError(), ErrorFromPayload(), ParseJson() (+13 more)

### Community 26 - "Community 26"
Cohesion: 0.19
Nodes (22): LoginPayload(), RegisterPayload(), LoginIdentifier(), CreateAuthRoutes(), AttachCaptcha(), CaptchaPayload, ClearAuthFailures(), ConsumeCaptcha() (+14 more)

### Community 27 - "Community 27"
Cohesion: 0.10
Nodes (21): DidarCompany, DidarCompanyDocument, DidarCompanyModel, DidarCompanySchema, PurchaseItemSchema, PurchaseRequestAttrs, PurchaseRequestDocument, PurchaseRequestModel (+13 more)

### Community 28 - "Community 28"
Cohesion: 0.11
Nodes (18): connect-mongo, cors, dotenv, express-session, helmet, morgan, createApp(), config (+10 more)

### Community 29 - "Community 29"
Cohesion: 0.23
Nodes (22): CUSTOMER_LOCAL_KEYS, displayTitle(), ensureLists(), fromLookup(), getContact(), getProduct(), getUser(), hydrateRecord() (+14 more)

### Community 30 - "Community 30"
Cohesion: 0.21
Nodes (21): RequireCustomer(), AcceptRequestFiles(), CreateCustomerRoutes(), CurrentCustomer(), FINANCE_TABS, paymentDealOptions(), pickTab(), RegisterFinanceRoutes() (+13 more)

### Community 31 - "Community 31"
Cohesion: 0.16
Nodes (7): cards, recentDocs, recentRequests, initialItems, reviewDealId, reviewText, toItem

### Community 32 - "Community 32"
Cohesion: 0.11
Nodes (19): dependencies, ag-grid-community, ag-grid-react, bcryptjs, connect-mongo, cookie-signature, cors, dotenv (+11 more)

### Community 33 - "Community 33"
Cohesion: 0.12
Nodes (14): esbuild, { build }, { join }, { mkdirSync }, outdir, root, dist, { join } (+6 more)

### Community 34 - "Community 34"
Cohesion: 0.11
Nodes (18): exceljs, capped, docs, hit, jpeg, manual, ok(), pdf (+10 more)

### Community 35 - "Community 35"
Cohesion: 0.20
Nodes (18): CartItem, CatalogProduct, fa(), itemsPayload(), readInitialItems(), WireDealWorkspace(), appendProducts(), closeEditor() (+10 more)

### Community 36 - "Community 36"
Cohesion: 0.19
Nodes (15): WireBaleMessenger(), buildItem(), buildUserItem(), encodeFormBody(), formatCount(), formatTime(), historyQuery(), loadHistory() (+7 more)

### Community 37 - "Community 37"
Cohesion: 0.22
Nodes (17): metaLine(), productFromCard(), WirePurchaseForm(), addButton(), appendProducts(), canSubmit(), emptyCatalog(), loadPage() (+9 more)

### Community 38 - "Community 38"
Cohesion: 0.30
Nodes (16): RequireAuth(), SerializeMember(), ClipText(), CreateAccountRoutes(), fail(), LocalMobile(), RenderAccount(), RenderPanel() (+8 more)

### Community 39 - "Community 39"
Cohesion: 0.11
Nodes (18): devDependencies, concurrently, esbuild, selfsigned, tailwindcss, @tailwindcss/cli, tsx, @types/cookie-signature (+10 more)

### Community 40 - "Community 40"
Cohesion: 0.24
Nodes (16): DidarProduct, DidarProductDocument, DidarProductModel, DidarProductSchema, InvalidateDidarCustomerCache(), accountingDefaults(), asRecord(), buyerInfo() (+8 more)

### Community 41 - "Community 41"
Cohesion: 0.12
Nodes (16): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, jsx, lib, module, moduleResolution, noEmit (+8 more)

### Community 42 - "Community 42"
Cohesion: 0.29
Nodes (10): mssql, main(), main(), quoteName(), ConnectSql(), DisconnectSql(), sqlConfig(), LoadCustomerSqlInvoices() (+2 more)

### Community 43 - "Community 43"
Cohesion: 0.23
Nodes (12): selfsigned, PanelBaseUrl(), PublicBase(), logListenUrls(), DevTlsCredentials, DevUrlScheme(), isIpv4(), LanAddress (+4 more)

### Community 44 - "Community 44"
Cohesion: 0.17
Nodes (10): BaleMessageQuery, BaleMessagesPage, BaleMessageView, BaleWebhookStatus, BaleSendError, IsBaleCommandText(), ListBaleMessages(), BaleUsersPage (+2 more)

### Community 45 - "Community 45"
Cohesion: 0.32
Nodes (13): CreateBaleRoutes(), RequireBot(), BuildBaleWebhookUrl(), EnsureBaleWebhookRegistered(), GetBaleWebhookStatus(), IsBaleConfigured(), ListBaleMessagesPaged(), ParseBaleMessageQuery() (+5 more)

### Community 46 - "Community 46"
Cohesion: 0.19
Nodes (10): accountInvoice, balances, requests, DidarInvoiceView, BuildSqlBalances(), DealBalance, PaymentState, PresentSqlInvoiceCard() (+2 more)

### Community 47 - "Community 47"
Cohesion: 0.21
Nodes (6): totalCompanies, totalCustomers, totalDeals, usersActive, usersTotal, totalProducts

### Community 48 - "Community 48"
Cohesion: 0.17
Nodes (12): scripts, build, build:clean, build:server, build:views, css:build, css:watch, dev (+4 more)

### Community 49 - "Community 49"
Cohesion: 0.20
Nodes (10): mongoose, DidarCustomer, DidarCustomerDocument, DidarCustomerModel, DidarCustomerSchema, DidarRecord, DidarUser, DidarUserDocument (+2 more)

### Community 50 - "Community 50"
Cohesion: 0.39
Nodes (12): WireProductSearch(), actionFor(), flash(), highlighted(), message(), pill(), render(), search() (+4 more)

### Community 51 - "Community 51"
Cohesion: 0.24
Nodes (9): Member, MemberAttrs, MemberDocument, MemberModel, MemberSchema, CustomerPanelStats(), FaNumber(), Greeting() (+1 more)

### Community 52 - "Community 52"
Cohesion: 0.24
Nodes (12): appendReplyMarkup(), buildDidarReplyMarkup(), chatLabel(), isImageMime(), logOutboundBaleMessage(), NotifyExpertPurchaseRequest(), replyMarkupFields(), sendBaleDocument() (+4 more)

### Community 53 - "Community 53"
Cohesion: 0.20
Nodes (5): stateClass, hasTrend, totalDocs, docs, ordersByDeal

### Community 54 - "Community 54"
Cohesion: 0.46
Nodes (8): WirePurchaseHistory(), buildHistoryItem(), el(), formatHistoryTime(), loadHistory(), renderHistory(), renderHistoryPager(), setHistoryStatus()

### Community 55 - "Community 55"
Cohesion: 0.36
Nodes (6): attachConnectionListeners(), ConnectMongo(), GetMongoStatus(), getMongoUri(), READY_STATE_LABEL, router

### Community 56 - "Community 56"
Cohesion: 0.25
Nodes (5): ApiEnvelope, Paged, CatalogProduct, PurchaseHistoryItem, PurchaseItem

### Community 57 - "Community 57"
Cohesion: 0.32
Nodes (7): BaleApiError, baleMultipartRequest(), baleRequest(), callBaleWebhookMethod(), DeleteBaleWebhook(), VerifyBaleBotToken(), GetBaleBotToken()

### Community 58 - "Community 58"
Cohesion: 0.43
Nodes (5): collectionNames(), MigrateDidarCollections(), mongoErrorCode(), moveCollection(), RENAMES

### Community 59 - "Community 59"
Cohesion: 0.43
Nodes (6): CreateCatalogRoutes(), ListFileCatalogPage(), LoadProductCatalog(), PageSheetRows(), ResolveCatalogSelection(), SearchProductCatalog()

### Community 61 - "Community 61"
Cohesion: 0.29
Nodes (5): pageCount, pageNum, perPage, statCards, toRow

### Community 63 - "Community 63"
Cohesion: 0.33
Nodes (5): docs, namedFirst, page, yeh, PageCatalogProducts()

### Community 64 - "Community 64"
Cohesion: 0.33
Nodes (5): BaleUser, BaleUserAttrs, BaleUserDocument, BaleUserModel, BaleUserSchema

### Community 65 - "Community 65"
Cohesion: 0.33
Nodes (5): DidarLookup, DidarLookupAttrs, DidarLookupDocument, DidarLookupModel, DidarLookupSchema

### Community 66 - "Community 66"
Cohesion: 0.47
Nodes (4): catUrl(), groupUrl(), multiGroup, subUrl()

## Knowledge Gaps
- **17 isolated node(s):** `concurrently`, `cookie-signature`, `ejs`, `tailwindcss`, `@tailwindcss/cli` (+12 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 444 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `mongoose` connect `Community 49` to `Community 0`, `Community 2`, `Community 3`, `Community 4`, `Community 5`, `Community 9`, `Community 10`, `Community 11`, `Community 16`, `Community 21`, `Community 23`, `Community 27`, `Community 28`, `Community 40`, `Community 51`, `Community 55`, `Community 58`, `Community 64`, `Community 65`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `CreateDeveloperRoutes()` (e.g. with `RequireDeveloper()` and `InvoiceKindClass()`) actually correct?**
  _`CreateDeveloperRoutes()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `concurrently`, `cookie-signature`, `ejs` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06862745098039216 - nodes in this community are weakly interconnected._
- **Why does `ToEnglishDigits()` connect `Community 38` to `Community 0`, `Community 1`, `Community 3`, `Community 4`, `Community 9`, `Community 43`, `Community 12`, `Community 14`, `Community 15`, `Community 16`, `Community 18`, `Community 21`, `Community 22`, `Community 26`, `Community 59`, `Community 30`, `Community 63`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.08294209702660407 - nodes in this community are weakly interconnected._
- **Why does `express` connect `Community 0` to `Community 1`, `Community 38`, `Community 7`, `Community 9`, `Community 10`, `Community 42`, `Community 43`, `Community 45`, `Community 55`, `Community 26`, `Community 59`, `Community 28`, `Community 30`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._