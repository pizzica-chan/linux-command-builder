/*
 * AWS CLI の、操作ごとのオプションの名前の一覧。PowerShell 版と同じファイル。
 * AWS CLI 2.44.8 の公式のリファレンスから、tools/aws/options.js（Linux 版にある）で作る。手では直さない。
 * サービスの名前の行のあとに、「操作 オプション オプション …」の行が続く。頭の -- は省く。
 * 名前の後ろの = は値が要るもの、* は値をいくつでも並べられるもの、! は no- を付けた形もあるもの。
 * @ は --cli-input-json、--cli-input-yaml、--generate-cli-skeleton の 3 つ
 */
(function (root) {
  'use strict';

  const FORM = ' --cli-input-json= --cli-input-yaml= --generate-cli-skeleton?';
  // どの操作にも書けるもの
  const COMMON = 'debug endpoint-url= no-verify-ssl no-paginate output= query= profile= region= version color= no-sign-request ca-bundle= cli-read-timeout= cli-connect-timeout= cli-binary-format= no-cli-pager cli-auto-prompt no-cli-auto-prompt cli-error-format= help';
  // リファレンスには書いていないが、使えるもの（ページの続きを自分で取るオプションなど）。どの操作にあるかまでは調べていないので、ないとは言わない
  const SILENT = 'next-token= max-results= marker= max-records= limit= continuation-token= max-keys= key-marker= exclusive-start-key= max-buckets= max-directory-buckets= max-uploads= upload-id-marker= max-annotation-results= version-id-marker= max-parts= part-number-marker= max-datapoints= number-of-lines= exclusive-start-backup-arn= exclusive-start-table-name= preferred-cache-cluster-a-zs* code-sha-256= start-record-name= start-record-identifier= start-record-type= source-security-group-owner-id= source-security-group-name= from-port= to-port= ip-protocol= cidr-ip= authentication-code-1= authentication-code-2=';
  const LIST = `
    s3
      cp dryrun quiet include= exclude= acl= follow-symlinks! no-guess-mime-type sse= sse-c= sse-c-key= sse-kms-key-id= sse-c-copy-source= sse-c-copy-source-key= storage-class= tags* grants* website-redirect= content-type= cache-control= content-disposition= content-encoding= content-language= expires= source-region= only-show-errors no-progress progress-frequency= progress-multiline page-size= ignore-glacier-warnings force-glacier-transfer request-payer= checksum-mode= checksum-algorithm= metadata= copy-props= metadata-directive= expected-size= recursive case-conflict= no-overwrite
      ls recursive page-size= human-readable summarize request-payer= bucket-name-prefix= bucket-region=
      mb tags*
      mv dryrun quiet include= exclude= acl= follow-symlinks! no-guess-mime-type sse= sse-c= sse-c-key= sse-kms-key-id= sse-c-copy-source= sse-c-copy-source-key= storage-class= tags* grants* website-redirect= content-type= cache-control= content-disposition= content-encoding= content-language= expires= source-region= only-show-errors no-progress progress-frequency= progress-multiline page-size= ignore-glacier-warnings force-glacier-transfer request-payer= checksum-mode= checksum-algorithm= metadata= copy-props= metadata-directive= recursive validate-same-s3-paths case-conflict= no-overwrite
      presign expires-in= upload-id= part-number=
      rb force
      rm dryrun quiet recursive request-payer= include= exclude= only-show-errors page-size=
      sync dryrun quiet include= exclude= acl= follow-symlinks! no-guess-mime-type sse= sse-c= sse-c-key= sse-kms-key-id= sse-c-copy-source= sse-c-copy-source-key= storage-class= tags* grants* website-redirect= content-type= cache-control= content-disposition= content-encoding= content-language= expires= source-region= only-show-errors no-progress progress-frequency= progress-multiline page-size= ignore-glacier-warnings force-glacier-transfer request-payer= checksum-mode= checksum-algorithm= metadata= copy-props= metadata-directive= case-conflict= no-overwrite size-only exact-timestamps delete
      website index-document= error-document=
    s3api
      abort-multipart-upload @ bucket= key= upload-id= request-payer= expected-bucket-owner= if-match-initiated-time=
      complete-multipart-upload @ bucket= key= multipart-upload= upload-id= checksum-crc32= checksum-crc32-c= checksum-crc64-nvme= checksum-sha1= checksum-sha256= checksum-sha512= checksum-md5= checksum-xxhash64= checksum-xxhash3= checksum-xxhash128= checksum-type= mpu-object-size= request-payer= expected-bucket-owner= if-match= if-none-match= sse-customer-algorithm= sse-customer-key= sse-customer-key-md5=
      copy-object @ acl= bucket= cache-control= checksum-algorithm= content-disposition= content-encoding= content-language= content-type= copy-source= copy-source-if-match= copy-source-if-modified-since= copy-source-if-none-match= copy-source-if-unmodified-since= expires= grant-full-control= grant-read= grant-read-acp= grant-write-acp= if-match= if-none-match= key= metadata= metadata-directive= tagging-directive= annotation-directive= server-side-encryption= storage-class= website-redirect-location= sse-customer-algorithm= sse-customer-key= sse-customer-key-md5= ssekms-key-id= ssekms-encryption-context= bucket-key-enabled! copy-source-sse-customer-algorithm= copy-source-sse-customer-key= copy-source-sse-customer-key-md5= request-payer= tagging= object-lock-mode= object-lock-retain-until-date= object-lock-legal-hold-status= object-lock-event-hold= object-lock-event-hold-duration-days= object-lock-event-hold-duration-years= expected-bucket-owner= expected-source-bucket-owner=
      create-bucket @ acl= bucket= create-bucket-configuration= grant-full-control= grant-read= grant-read-acp= grant-write= grant-write-acp= object-lock-enabled-for-bucket! object-ownership= bucket-namespace=
      create-bucket-metadata-configuration @ bucket= content-md5= checksum-algorithm= metadata-configuration= expected-bucket-owner=
      create-bucket-metadata-table-configuration @ bucket= content-md5= checksum-algorithm= metadata-table-configuration= expected-bucket-owner=
      create-multipart-upload @ acl= bucket= cache-control= content-disposition= content-encoding= content-language= content-type= expires= grant-full-control= grant-read= grant-read-acp= grant-write-acp= key= metadata= server-side-encryption= storage-class= website-redirect-location= sse-customer-algorithm= sse-customer-key= sse-customer-key-md5= ssekms-key-id= ssekms-encryption-context= bucket-key-enabled! request-payer= tagging= object-lock-mode= object-lock-retain-until-date= object-lock-legal-hold-status= object-lock-event-hold= object-lock-event-hold-duration-days= object-lock-event-hold-duration-years= expected-bucket-owner= checksum-algorithm= checksum-type=
      create-session @ session-mode= bucket= server-side-encryption= ssekms-key-id= ssekms-encryption-context= bucket-key-enabled!
      delete-bucket @ bucket= expected-bucket-owner=
      delete-bucket-analytics-configuration @ bucket= id= expected-bucket-owner=
      delete-bucket-cors @ bucket= expected-bucket-owner=
      delete-bucket-encryption @ bucket= expected-bucket-owner=
      delete-bucket-intelligent-tiering-configuration @ bucket= id= expected-bucket-owner=
      delete-bucket-inventory-configuration @ bucket= id= expected-bucket-owner=
      delete-bucket-lifecycle @ bucket= expected-bucket-owner=
      delete-bucket-metadata-configuration @ bucket= expected-bucket-owner=
      delete-bucket-metadata-table-configuration @ bucket= expected-bucket-owner=
      delete-bucket-metrics-configuration @ bucket= id= expected-bucket-owner=
      delete-bucket-ownership-controls @ bucket= expected-bucket-owner=
      delete-bucket-policy @ bucket= expected-bucket-owner=
      delete-bucket-replication @ bucket= expected-bucket-owner=
      delete-bucket-tagging @ bucket= expected-bucket-owner=
      delete-bucket-website @ bucket= expected-bucket-owner=
      delete-object @ bucket= key= mfa= version-id= request-payer= bypass-governance-retention! expected-bucket-owner= if-match= if-match-last-modified-time= if-match-size=
      delete-object-annotation @ bucket= key= annotation-name= version-id= request-payer= expected-bucket-owner= object-if-match=
      delete-object-tagging @ bucket= key= version-id= expected-bucket-owner=
      delete-objects @ bucket= delete= mfa= request-payer= bypass-governance-retention! expected-bucket-owner= checksum-algorithm=
      delete-public-access-block @ bucket= expected-bucket-owner=
      get-bucket-abac @ bucket= expected-bucket-owner=
      get-bucket-accelerate-configuration @ bucket= expected-bucket-owner= request-payer=
      get-bucket-acl @ bucket= expected-bucket-owner=
      get-bucket-analytics-configuration @ bucket= id= expected-bucket-owner=
      get-bucket-cors @ bucket= expected-bucket-owner=
      get-bucket-default-storage-class @ bucket= expected-bucket-owner=
      get-bucket-encryption @ bucket= expected-bucket-owner=
      get-bucket-intelligent-tiering-configuration @ bucket= id= expected-bucket-owner=
      get-bucket-inventory-configuration @ bucket= id= expected-bucket-owner=
      get-bucket-lifecycle @ bucket= expected-bucket-owner=
      get-bucket-lifecycle-configuration @ bucket= expected-bucket-owner=
      get-bucket-location @ bucket= expected-bucket-owner=
      get-bucket-logging @ bucket= expected-bucket-owner=
      get-bucket-metadata-configuration @ bucket= expected-bucket-owner=
      get-bucket-metadata-table-configuration @ bucket= expected-bucket-owner=
      get-bucket-metrics-configuration @ bucket= id= expected-bucket-owner=
      get-bucket-notification @ bucket= expected-bucket-owner=
      get-bucket-notification-configuration @ bucket= expected-bucket-owner=
      get-bucket-ownership-controls @ bucket= expected-bucket-owner=
      get-bucket-policy @ bucket= expected-bucket-owner=
      get-bucket-policy-status @ bucket= expected-bucket-owner=
      get-bucket-replication @ bucket= expected-bucket-owner=
      get-bucket-request-payment @ bucket= expected-bucket-owner=
      get-bucket-tagging @ bucket= expected-bucket-owner=
      get-bucket-versioning @ bucket= expected-bucket-owner=
      get-bucket-website @ bucket= expected-bucket-owner=
      get-object bucket= if-match= if-modified-since= if-none-match= if-unmodified-since= key= range= response-cache-control= response-content-disposition= response-content-encoding= response-content-language= response-content-type= response-expires= version-id= sse-customer-algorithm= sse-customer-key= sse-customer-key-md5= request-payer= part-number= expected-bucket-owner= checksum-mode=
      get-object-acl @ bucket= key= version-id= request-payer= expected-bucket-owner=
      get-object-annotation bucket= key= annotation-name= version-id= request-payer= expected-bucket-owner= checksum-mode=
      get-object-attributes @ bucket= key= version-id= max-parts= part-number-marker= sse-customer-algorithm= sse-customer-key= sse-customer-key-md5= request-payer= expected-bucket-owner= object-attributes*
      get-object-legal-hold @ bucket= key= version-id= request-payer= expected-bucket-owner=
      get-object-lock-configuration @ bucket= expected-bucket-owner=
      get-object-retention @ bucket= key= version-id= request-payer= expected-bucket-owner=
      get-object-tagging @ bucket= key= version-id= expected-bucket-owner= request-payer=
      get-object-torrent bucket= key= request-payer= expected-bucket-owner=
      get-part bucket= key= range= request-payer= upload-id= part-number= expected-bucket-owner= checksum-mode=
      get-public-access-block @ bucket= expected-bucket-owner=
      head-bucket @ bucket= expected-bucket-owner=
      head-object @ bucket= if-match= if-modified-since= if-none-match= if-unmodified-since= key= range= response-cache-control= response-content-disposition= response-content-encoding= response-content-language= response-content-type= response-expires= version-id= sse-customer-algorithm= sse-customer-key= sse-customer-key-md5= request-payer= part-number= expected-bucket-owner= checksum-mode=
      list-bucket-analytics-configurations @ bucket= continuation-token= expected-bucket-owner=
      list-bucket-intelligent-tiering-configurations @ bucket= continuation-token= expected-bucket-owner=
      list-bucket-inventory-configurations @ bucket= continuation-token= expected-bucket-owner=
      list-bucket-metrics-configurations @ bucket= continuation-token= expected-bucket-owner=
      list-buckets @ prefix= bucket-region= starting-token= page-size= max-items=
      list-directory-buckets @ starting-token= page-size= max-items=
      list-multipart-uploads @ bucket= delimiter= encoding-type= prefix= expected-bucket-owner= request-payer= starting-token= page-size= max-items=
      list-object-annotations @ bucket= key= version-id= annotation-prefix= request-payer= expected-bucket-owner= starting-token= page-size= max-items=
      list-object-versions @ bucket= delimiter= encoding-type= prefix= expected-bucket-owner= request-payer= optional-object-attributes* starting-token= page-size= max-items=
      list-objects @ bucket= delimiter= encoding-type= prefix= request-payer= expected-bucket-owner= optional-object-attributes* starting-token= page-size= max-items=
      list-objects-v2 @ bucket= delimiter= encoding-type= prefix= fetch-owner! start-after= request-payer= expected-bucket-owner= optional-object-attributes* starting-token= page-size= max-items=
      list-parts @ bucket= key= upload-id= request-payer= expected-bucket-owner= sse-customer-algorithm= sse-customer-key= sse-customer-key-md5= starting-token= page-size= max-items=
      put-bucket-abac @ bucket= content-md5= checksum-algorithm= expected-bucket-owner= abac-status=
      put-bucket-accelerate-configuration @ bucket= accelerate-configuration= expected-bucket-owner= checksum-algorithm=
      put-bucket-acl @ acl= access-control-policy= bucket= content-md5= checksum-algorithm= grant-full-control= grant-read= grant-read-acp= grant-write= grant-write-acp= expected-bucket-owner=
      put-bucket-analytics-configuration @ bucket= id= analytics-configuration= expected-bucket-owner=
      put-bucket-cors @ bucket= cors-configuration= content-md5= checksum-algorithm= expected-bucket-owner=
      put-bucket-default-storage-class @ bucket= content-md5= checksum-algorithm= expected-bucket-owner= default-storage-class-configuration=
      put-bucket-encryption @ bucket= content-md5= checksum-algorithm= server-side-encryption-configuration= expected-bucket-owner=
      put-bucket-intelligent-tiering-configuration @ bucket= id= expected-bucket-owner= intelligent-tiering-configuration=
      put-bucket-inventory-configuration @ bucket= id= inventory-configuration= expected-bucket-owner=
      put-bucket-lifecycle @ bucket= content-md5= checksum-algorithm= lifecycle-configuration= expected-bucket-owner=
      put-bucket-lifecycle-configuration @ bucket= checksum-algorithm= lifecycle-configuration= expected-bucket-owner= transition-default-minimum-object-size=
      put-bucket-logging @ bucket= bucket-logging-status= content-md5= checksum-algorithm= expected-bucket-owner=
      put-bucket-metrics-configuration @ bucket= id= metrics-configuration= expected-bucket-owner=
      put-bucket-notification @ bucket= content-md5= checksum-algorithm= notification-configuration= expected-bucket-owner=
      put-bucket-notification-configuration @ bucket= notification-configuration= expected-bucket-owner= skip-destination-validation!
      put-bucket-ownership-controls @ bucket= content-md5= expected-bucket-owner= ownership-controls= checksum-algorithm=
      put-bucket-policy @ bucket= content-md5= checksum-algorithm= confirm-remove-self-bucket-access! policy= expected-bucket-owner=
      put-bucket-replication @ bucket= content-md5= checksum-algorithm= replication-configuration= token= expected-bucket-owner=
      put-bucket-request-payment @ bucket= content-md5= checksum-algorithm= request-payment-configuration= expected-bucket-owner=
      put-bucket-tagging @ bucket= content-md5= checksum-algorithm= tagging= expected-bucket-owner=
      put-bucket-versioning @ bucket= content-md5= checksum-algorithm= mfa= versioning-configuration= expected-bucket-owner=
      put-bucket-website @ bucket= content-md5= checksum-algorithm= website-configuration= expected-bucket-owner=
      put-object @ acl= body= bucket= cache-control= content-disposition= content-encoding= content-language= content-length= content-md5= content-type= checksum-algorithm= checksum-crc32= checksum-crc32-c= checksum-crc64-nvme= checksum-sha1= checksum-sha256= checksum-sha512= checksum-md5= checksum-xxhash64= checksum-xxhash3= checksum-xxhash128= expires= if-match= if-none-match= grant-full-control= grant-read= grant-read-acp= grant-write-acp= key= write-offset-bytes= metadata= server-side-encryption= storage-class= website-redirect-location= sse-customer-algorithm= sse-customer-key= sse-customer-key-md5= ssekms-key-id= ssekms-encryption-context= bucket-key-enabled! request-payer= tagging= object-lock-mode= object-lock-retain-until-date= object-lock-legal-hold-status= object-lock-event-hold= object-lock-event-hold-duration-days= object-lock-event-hold-duration-years= expected-bucket-owner=
      put-object-acl @ acl= access-control-policy= bucket= content-md5= checksum-algorithm= grant-full-control= grant-read= grant-read-acp= grant-write= grant-write-acp= key= request-payer= version-id= expected-bucket-owner=
      put-object-annotation @ bucket= key= version-id= annotation-name= annotation-payload= object-if-match= checksum-algorithm= checksum-crc32= checksum-crc32-c= checksum-crc64-nvme= checksum-sha1= checksum-sha256= checksum-sha512= checksum-md5= checksum-xxhash64= checksum-xxhash3= checksum-xxhash128= content-md5= request-payer= expected-bucket-owner=
      put-object-legal-hold @ bucket= key= legal-hold= request-payer= version-id= content-md5= checksum-algorithm= expected-bucket-owner=
      put-object-lock-configuration @ bucket= object-lock-configuration= request-payer= token= content-md5= checksum-algorithm= expected-bucket-owner=
      put-object-retention @ bucket= key= retention= request-payer= version-id= bypass-governance-retention! content-md5= checksum-algorithm= expected-bucket-owner=
      put-object-tagging @ bucket= key= version-id= content-md5= checksum-algorithm= tagging= expected-bucket-owner= request-payer=
      put-public-access-block @ bucket= content-md5= checksum-algorithm= public-access-block-configuration= expected-bucket-owner=
      rename-object @ bucket= key= rename-source= destination-if-match= destination-if-none-match= destination-if-modified-since= destination-if-unmodified-since= source-if-match= source-if-none-match= source-if-modified-since= source-if-unmodified-since= client-token=
      restore-object @ bucket= key= version-id= restore-request= request-payer= checksum-algorithm= expected-bucket-owner=
      select-object-content bucket= key= sse-customer-algorithm= sse-customer-key= sse-customer-key-md5= expression= expression-type= request-progress= input-serialization= output-serialization= scan-range= expected-bucket-owner=
      update-bucket-metadata-annotation-table-configuration @ bucket= content-md5= checksum-algorithm= annotation-table-configuration= expected-bucket-owner=
      update-bucket-metadata-inventory-table-configuration @ bucket= content-md5= checksum-algorithm= inventory-table-configuration= expected-bucket-owner=
      update-bucket-metadata-journal-table-configuration @ bucket= content-md5= checksum-algorithm= journal-table-configuration= expected-bucket-owner=
      update-object-encryption @ bucket= key= version-id= object-encryption= request-payer= expected-bucket-owner= content-md5= checksum-algorithm=
      upload-part @ body= bucket= content-length= content-md5= checksum-algorithm= checksum-crc32= checksum-crc32-c= checksum-crc64-nvme= checksum-sha1= checksum-sha256= checksum-sha512= checksum-md5= checksum-xxhash64= checksum-xxhash3= checksum-xxhash128= key= part-number= upload-id= sse-customer-algorithm= sse-customer-key= sse-customer-key-md5= request-payer= expected-bucket-owner=
      upload-part-copy @ bucket= copy-source= copy-source-if-match= copy-source-if-modified-since= copy-source-if-none-match= copy-source-if-unmodified-since= copy-source-range= key= part-number= upload-id= sse-customer-algorithm= sse-customer-key= sse-customer-key-md5= copy-source-sse-customer-algorithm= copy-source-sse-customer-key= copy-source-sse-customer-key-md5= request-payer= expected-bucket-owner= expected-source-bucket-owner=
      write-get-object-response @ request-route= request-token= body= status-code= error-code= error-message= accept-ranges= cache-control= content-disposition= content-encoding= content-language= content-length= content-range= content-type= checksum-crc32= checksum-crc32-c= checksum-crc64-nvme= checksum-sha1= checksum-sha256= checksum-sha512= checksum-md5= checksum-xxhash64= checksum-xxhash3= checksum-xxhash128= delete-marker! e-tag= expires= expiration= last-modified= missing-meta= metadata= object-lock-mode= object-lock-legal-hold-status= object-lock-retain-until-date= parts-count= replication-status= request-charged= restore= server-side-encryption= sse-customer-algorithm= ssekms-key-id= sse-customer-key-md5= storage-class= tag-count= version-id= bucket-key-enabled!
    ec2
      accept-address-transfer @ address= tag-specifications* dry-run!
      accept-capacity-reservation-billing-ownership @ dry-run! capacity-reservation-id=
      accept-reserved-instances-exchange-quote @ dry-run! reserved-instance-ids* target-configurations*
      accept-transit-gateway-client-vpn-attachment @ transit-gateway-attachment-id= dry-run!
      accept-transit-gateway-multicast-domain-associations @ transit-gateway-multicast-domain-id= transit-gateway-attachment-id= subnet-ids* dry-run!
      accept-transit-gateway-peering-attachment @ transit-gateway-attachment-id= dry-run!
      accept-transit-gateway-sse-connect-attachment @ transit-gateway-attachment-id= dry-run!
      accept-transit-gateway-vpc-attachment @ transit-gateway-attachment-id= dry-run!
      accept-vpc-endpoint-connections @ dry-run! service-id= vpc-endpoint-ids* transit-gateway-attachment-ids*
      accept-vpc-peering-connection @ dry-run! vpc-peering-connection-id=
      advertise-byoip-cidr @ cidr= asn= dry-run! network-border-group=
      allocate-address @ domain= address= public-ipv4-pool= network-border-group= customer-owned-ipv4-pool= tag-specifications* ipam-pool-id= dry-run!
      allocate-hosts @ instance-family= tag-specifications* host-recovery= outpost-arn= host-maintenance= asset-ids* availability-zone-id= cpu-options= auto-placement= client-token= instance-type= quantity= availability-zone=
      allocate-ipam-pool-cidr @ dry-run! ipam-pool-id= cidr= netmask-length= client-token= description= preview-next-cidr! allowed-cidrs* disallowed-cidrs* tag-specifications*
      apply-security-groups-to-client-vpn-target-network @ client-vpn-endpoint-id= vpc-id= security-group-ids* dry-run!
      assign-ipv6-addresses @ ipv6-prefix-count= ipv6-prefixes* network-interface-id= ipv6-addresses* ipv6-address-count=
      assign-private-ip-addresses @ ipv4-prefixes* ipv4-prefix-count= network-interface-id= private-ip-addresses* secondary-private-ip-address-count= allow-reassignment!
      assign-private-nat-gateway-address @ nat-gateway-id= private-ip-addresses* private-ip-address-count= dry-run!
      associate-address @ allocation-id= instance-id= public-ip= dry-run! network-interface-id= private-ip-address= allow-reassociation!
      associate-application-status-check @ application-status-check-id= target-tag-associations* instance-ids* client-token= dry-run!
      associate-capacity-reservation-billing-owner @ dry-run! capacity-reservation-id= unused-reservation-billing-owner-id=
      associate-client-vpn-target-network @ client-vpn-endpoint-id= subnet-id= client-token= dry-run! availability-zone= availability-zone-id=
      associate-dhcp-options @ dhcp-options-id= vpc-id= dry-run!
      associate-enclave-certificate-iam-role @ certificate-arn= role-arn= dry-run!
      associate-iam-instance-profile @ iam-instance-profile= instance-id=
      associate-instance-event-window @ dry-run! instance-event-window-id= association-target=
      associate-ipam-byoasn @ dry-run! asn= cidr=
      associate-ipam-resource-discovery @ dry-run! ipam-id= ipam-resource-discovery-id= tag-specifications* client-token=
      associate-kms-key-id @ snapshot-id= kms-key-id= dry-run!
      associate-nat-gateway-address @ nat-gateway-id= allocation-ids* private-ip-addresses* dry-run! availability-zone= availability-zone-id=
      associate-networking-flex-cost-allocation-policy @ fca-policy-id= network-resource-ids* network-resource-scope= client-token= dry-run!
      associate-route-server @ route-server-id= vpc-id= dry-run!
      associate-route-table @ gateway-id= public-ipv4-pool= dry-run! subnet-id= route-table-id=
      associate-security-group-vpc @ group-id= vpc-id= dry-run!
      associate-subnet-cidr-block @ ipv6-ipam-pool-id= ipv6-netmask-length= subnet-id= ipv6-cidr-block=
      associate-transit-gateway-multicast-domain @ transit-gateway-multicast-domain-id= transit-gateway-attachment-id= subnet-ids* dry-run!
      associate-transit-gateway-policy-table @ transit-gateway-policy-table-id= transit-gateway-attachment-id= dry-run!
      associate-transit-gateway-route-table @ transit-gateway-route-table-id= transit-gateway-attachment-id= dry-run!
      associate-trunk-interface @ branch-interface-id= trunk-interface-id= vlan-id= gre-key= client-token= dry-run!
      associate-vpc-cidr-block @ cidr-block= ipv6-cidr-block-network-border-group= ipv6-pool= ipv6-cidr-block= ipv4-ipam-pool-id= ipv4-netmask-length= ipv6-ipam-pool-id= ipv6-netmask-length= vpc-id= amazon-provided-ipv6-cidr-block!
      attach-classic-link-vpc @ dry-run! instance-id= vpc-id= groups*
      attach-image-watermark @ image-id= watermark-name= dry-run!
      attach-internet-gateway @ dry-run! internet-gateway-id= vpc-id=
      attach-network-interface @ network-card-index= ena-srd-specification= ena-queue-count= dry-run! network-interface-id= instance-id= device-index=
      attach-verified-access-trust-provider @ verified-access-instance-id= verified-access-trust-provider-id= client-token= dry-run!
      attach-volume @ device= instance-id= volume-id= ebs-card-index= dry-run!
      attach-vpn-gateway @ vpc-id= vpn-gateway-id= dry-run!
      authorize-client-vpn-ingress @ client-vpn-endpoint-id= target-network-cidr= access-group-id= authorize-all-groups! description= client-token= dry-run!
      authorize-security-group-egress @ tag-specifications* dry-run! group-id= ip-permissions* protocol= port= cidr= source-group= group-owner=
      authorize-security-group-ingress @ group-id= group-name= ip-permissions* tag-specifications* dry-run! protocol= port= cidr= source-group= group-owner=
      batch-modify-ipam-routing-policy-registrations @ dry-run! ipam-internet-registry-association-id= delta-json= force! client-token=
      bundle-instance @ instance-id= storage= dry-run! bucket= prefix= owner-akid= owner-sak= policy=
      cancel-bundle-task @ bundle-id= dry-run!
      cancel-capacity-reservation @ capacity-reservation-id= dry-run! apply-cancellation-charges= quote-id=
      cancel-capacity-reservation-fleets @ dry-run! capacity-reservation-fleet-ids*
      cancel-conversion-task @ dry-run! conversion-task-id= reason-message=
      cancel-declarative-policies-report @ dry-run! report-id=
      cancel-export-task @ export-task-id=
      cancel-image-launch-permission @ image-id= dry-run!
      cancel-import-task @ cancel-reason= dry-run! import-task-id=
      cancel-reserved-instances-listing @ reserved-instances-listing-id=
      cancel-spot-fleet-requests @ dry-run! spot-fleet-request-ids* terminate-instances!
      cancel-spot-instance-requests @ dry-run! spot-instance-request-ids*
      confirm-product-instance @ instance-id= product-code= dry-run!
      copy-fpga-image @ dry-run! source-fpga-image-id= description= name= source-region= client-token=
      copy-image @ client-token= description= encrypted! kms-key-id= name= source-image-id= source-region= destination-outpost-arn= copy-image-tags! tag-specifications* snapshot-copy-completion-duration-minutes= destination-availability-zone= destination-availability-zone-id= dry-run!
      copy-snapshot @ description= destination-outpost-arn= destination-region= encrypted! kms-key-id= presigned-url= source-region= source-snapshot-id= tag-specifications* completion-duration-minutes= destination-availability-zone= dry-run!
      copy-volumes @ source-volume-id= iops= size= volume-type= dry-run! tag-specifications* multi-attach-enabled! throughput= client-token= encrypted! kms-key-id=
      create-application-status-check @ health-check-paths* aggregation= protocol= port= path= device-index= ip-version= ip-scope= interval= timeout= failure-threshold= success-threshold= status-code-matcher= initialization-grace-period-seconds= tag-specifications* client-token= dry-run!
      create-capacity-manager-data-export @ s3-bucket-name= s3-bucket-prefix= schedule= output-format= client-token= dry-run! tag-specifications*
      create-capacity-reservation @ client-token= instance-type= instance-platform= availability-zone= availability-zone-id= tenancy= instance-count= ebs-optimized! ephemeral-storage! end-date= end-date-type= instance-match-criteria= tag-specifications* dry-run! outpost-arn= placement-group-arn= start-date= commitment-duration= delivery-preference=
      create-capacity-reservation-by-splitting @ dry-run! client-token= source-capacity-reservation-id= instance-count= tag-specifications*
      create-capacity-reservation-cancellation-quote @ capacity-reservation-id= client-token= tag-specifications* dry-run!
      create-capacity-reservation-date-change-quote @ capacity-reservation-id= new-start-date= client-token= tag-specifications* dry-run!
      create-capacity-reservation-fleet @ allocation-strategy= client-token= instance-type-specifications* instance-requirements= availability-zone= availability-zone-id= tenancy= total-target-capacity= end-date= instance-match-criteria= tag-specifications* dry-run!
      create-carrier-gateway @ vpc-id= tag-specifications* dry-run! client-token=
      create-client-vpn-endpoint @ client-cidr-block= server-certificate-arn= authentication-options* connection-log-options= dns-servers* transport-protocol= vpn-port= description= split-tunnel! dry-run! client-token= tag-specifications* security-group-ids* vpc-id= self-service-portal= client-connect-options= session-timeout-hours= client-login-banner-options= client-route-enforcement-options= disconnect-on-session-timeout! endpoint-ip-address-type= traffic-ip-address-type= transit-gateway-configuration= device-posture-options=
      create-client-vpn-route @ client-vpn-endpoint-id= destination-cidr-block= target-vpc-subnet-id= description= client-token= dry-run!
      create-coip-cidr @ cidr= coip-pool-id= dry-run!
      create-coip-pool @ local-gateway-route-table-id= tag-specifications* dry-run!
      create-customer-gateway @ bgp-asn= public-ip= certificate-arn= type= tag-specifications* device-name= ip-address= bgp-asn-extended= dry-run!
      create-default-subnet @ availability-zone= dry-run! ipv6-native! availability-zone-id=
      create-default-vpc @ dry-run!
      create-delegate-mac-volume-ownership-task @ client-token= dry-run! instance-id= mac-credentials= tag-specifications*
      create-dhcp-options @ dhcp-configurations* tag-specifications* dry-run!
      create-egress-only-internet-gateway @ client-token= dry-run! vpc-id= tag-specifications*
      create-fleet @ dry-run! client-token= spot-options= on-demand-options= reserved-capacity-options= excess-capacity-termination-policy= launch-template-configs* target-capacity-specification= terminate-instances-with-expiration! type= valid-from= valid-until= replace-unhealthy-instances! tag-specifications* context=
      create-flow-logs @ dry-run! client-token= deliver-logs-permission-arn= deliver-cross-account-role= log-group-name= resource-ids* resource-type= traffic-type= log-destination-type= log-destination= log-format= tag-specifications* max-aggregation-interval= destination-options= tag-field-specifications*
      create-fpga-image @ dry-run! input-storage-location= logs-storage-location= description= name= client-token= tag-specifications*
      create-image @ tag-specifications* snapshot-location= boot-mode-override= dry-run! instance-id= name= description= reboot! block-device-mappings*
      create-image-usage-report @ image-id= dry-run! resource-types* account-ids* client-token= tag-specifications*
      create-instance-connect-endpoint @ dry-run! subnet-id= security-group-ids* preserve-client-ip! client-token= tag-specifications* ip-address-type=
      create-instance-event-window @ dry-run! name= time-ranges* cron-expression= tag-specifications*
      create-instance-export-task @ tag-specifications* description= instance-id= target-environment= export-to-s3-task=
      create-internet-gateway @ tag-specifications* dry-run!
      create-interruptible-capacity-reservation-allocation @ capacity-reservation-id= instance-count= client-token= dry-run! tag-specifications* zero-size-preference=
      create-ipam @ dry-run! description= operating-regions* tag-specifications* client-token= tier= enable-private-gua! metered-account=
      create-ipam-external-resource-verification-token @ dry-run! ipam-id= tag-specifications* client-token=
      create-ipam-internet-registry-association @ dry-run! ipam-id= rir= organization-handle= description= tag-specifications* client-token=
      create-ipam-policy @ dry-run! tag-specifications* client-token= ipam-id=
      create-ipam-pool @ dry-run! ipam-scope-id= locale= source-ipam-pool-id= description= address-family= auto-import! publicly-advertisable! allocation-min-netmask-length= allocation-max-netmask-length= allocation-default-netmask-length= allocation-resource-tags* tag-specifications* client-token= aws-service= public-ip-source= source-resource=
      create-ipam-prefix-list-resolver @ dry-run! ipam-id= description= address-family= rules* tag-specifications* client-token=
      create-ipam-prefix-list-resolver-target @ dry-run! ipam-prefix-list-resolver-id= prefix-list-id= prefix-list-region= desired-version= track-latest-version! tag-specifications* client-token=
      create-ipam-resource-discovery @ dry-run! description= operating-regions* tag-specifications* client-token=
      create-ipam-routing-policy-registration @ dry-run! ipam-internet-registry-association-id= cidr= asns* permit-more-specific-announcements! max-length= description= force! client-token=
      create-ipam-scope @ dry-run! ipam-id= description= tag-specifications* client-token= external-authority-configuration=
      create-key-pair @ key-name= key-type= tag-specifications* key-format= dry-run!
      create-launch-template @ dry-run! client-token= launch-template-name= version-description= launch-template-data= operator= tag-specifications*
      create-launch-template-version @ dry-run! client-token= launch-template-id= launch-template-name= source-version= version-description= launch-template-data= resolve-alias!
      create-local-gateway-route @ destination-cidr-block= local-gateway-route-table-id= local-gateway-virtual-interface-group-id= dry-run! network-interface-id= destination-prefix-list-id=
      create-local-gateway-route-table @ local-gateway-id= mode= tag-specifications* dry-run!
      create-local-gateway-route-table-virtual-interface-group-association @ local-gateway-route-table-id= local-gateway-virtual-interface-group-id= tag-specifications* dry-run!
      create-local-gateway-route-table-vpc-association @ local-gateway-route-table-id= vpc-id= tag-specifications* dry-run!
      create-local-gateway-virtual-interface @ local-gateway-virtual-interface-group-id= outpost-lag-id= vlan= local-address= peer-address= peer-bgp-asn= tag-specifications* dry-run! peer-bgp-asn-extended=
      create-local-gateway-virtual-interface-group @ local-gateway-id= local-bgp-asn= local-bgp-asn-extended= tag-specifications* dry-run!
      create-mac-system-integrity-protection-modification-task @ client-token= dry-run! instance-id= mac-credentials= mac-system-integrity-protection-configuration= mac-system-integrity-protection-status= tag-specifications*
      create-managed-prefix-list @ dry-run! prefix-list-name= entries* max-entries= tag-specifications* address-family= client-token=
      create-metric-category @ metrics* tag-specifications* client-token= dry-run!
      create-nat-gateway @ availability-mode= allocation-id= client-token= dry-run! subnet-id= vpc-id= availability-zone-addresses* tag-specifications* connectivity-type= private-ip-address= secondary-allocation-ids* secondary-private-ip-addresses* secondary-private-ip-address-count=
      create-network-acl @ tag-specifications* client-token= dry-run! vpc-id=
      create-network-acl-entry @ dry-run! network-acl-id= rule-number= protocol= rule-action= egress ingress cidr-block= ipv6-cidr-block= icmp-type-code= port-range=
      create-network-insights-access-scope @ match-paths* exclude-paths* client-token= tag-specifications* dry-run!
      create-network-insights-path @ source-ip= destination-ip= source= destination= protocol= destination-port= tag-specifications* dry-run! client-token= filter-at-source= filter-at-destination=
      create-network-interface @ ipv4-prefixes* ipv4-prefix-count= ipv6-prefixes* ipv6-prefix-count= interface-type= tag-specifications* client-token= enable-primary-ipv6! connection-tracking-specification= operator= subnet-id= description= private-ip-address= groups* private-ip-addresses* secondary-private-ip-address-count= ipv6-addresses* ipv6-address-count= dry-run!
      create-network-interface-permission @ network-interface-id= aws-account-id= aws-service= permission= dry-run!
      create-networking-flex-cost-allocation-policy @ network-resource-type= nat-fca-policy-document= instance-fca-policy-document= pcx-fca-policy-document= show-back-enabled! description= tag-specifications* client-token= dry-run!
      create-placement-group @ partition-count= tag-specifications* spread-level= linked-group-id= operator= parent-group-id= dry-run! group-name= strategy=
      create-public-ipv4-pool @ dry-run! tag-specifications* network-border-group=
      create-replace-root-volume-task @ instance-id= snapshot-id= client-token= dry-run! tag-specifications* image-id= delete-replaced-root-volume! volume-initialization-rate= volume-id=
      create-reserved-instances-listing @ reserved-instances-id= instance-count= price-schedules* client-token=
      create-restore-image-task @ bucket= object-key= name= tag-specifications* dry-run!
      create-route @ destination-prefix-list-id= vpc-endpoint-id= transit-gateway-id= local-gateway-id= carrier-gateway-id= core-network-arn= odb-network-arn= dry-run! route-table-id= destination-cidr-block= gateway-id= destination-ipv6-cidr-block= egress-only-internet-gateway-id= instance-id= network-interface-id= vpc-peering-connection-id= nat-gateway-id=
      create-route-server @ amazon-side-asn= client-token= dry-run! persist-routes= persist-routes-duration= sns-notifications-enabled! tag-specifications*
      create-route-server-endpoint @ route-server-id= subnet-id= client-token= dry-run! tag-specifications*
      create-route-server-peer @ route-server-endpoint-id= peer-address= bgp-options= dry-run! tag-specifications*
      create-route-table @ tag-specifications* client-token= dry-run! vpc-id=
      create-secondary-network @ client-token= dry-run! ipv4-cidr-block= network-type= vlan-mode= tag-specifications* availability-zone= availability-zone-id= default-native-vlan=
      create-secondary-network-acl @ address-type= client-token= dry-run! secondary-network-id= tag-specifications*
      create-secondary-network-acl-association @ client-token= dry-run! secondary-network-acl-id= secondary-subnet-id= tag-specifications*
      create-secondary-network-acl-entries @ dry-run! entries* secondary-network-acl-id=
      create-secondary-subnet @ client-token= availability-zone= availability-zone-id= dry-run! ipv4-cidr-block= secondary-network-id= tag-specifications* ipv6-cidr-block=
      create-security-group @ description= group-name= vpc-id= tag-specifications* max-rules= dry-run!
      create-snapshot @ description= outpost-arn= volume-id= tag-specifications* location= dry-run!
      create-snapshots @ description= instance-specification= outpost-arn= tag-specifications* dry-run! copy-tags-from-source= location=
      create-spot-datafeed-subscription @ dry-run! bucket= prefix=
      create-store-image-task @ image-id= bucket= s3-object-tags* dry-run!
      create-subnet @ tag-specifications* availability-zone= availability-zone-id= cidr-block= ipv6-cidr-block= outpost-arn= vpc-id= ipv6-native! ipv4-ipam-pool-id= ipv4-netmask-length= ipv6-ipam-pool-id= ipv6-netmask-length= dry-run!
      create-subnet-cidr-reservation @ subnet-id= cidr= reservation-type= description= dry-run! tag-specifications*
      create-tags @ dry-run! resources* tags*
      create-traffic-mirror-filter @ description= tag-specifications* dry-run! client-token=
      create-traffic-mirror-filter-rule @ traffic-mirror-filter-id= traffic-direction= rule-number= rule-action= destination-port-range= source-port-range= protocol= destination-cidr-block= source-cidr-block= description= dry-run! client-token= tag-specifications*
      create-traffic-mirror-session @ network-interface-id= traffic-mirror-target-id= traffic-mirror-filter-id= packet-length= session-number= virtual-network-id= description= tag-specifications* dry-run! client-token=
      create-traffic-mirror-target @ network-interface-id= network-load-balancer-arn= description= tag-specifications* dry-run! client-token= gateway-load-balancer-endpoint-id=
      create-transit-gateway @ description= options= tag-specifications* dry-run!
      create-transit-gateway-connect @ transport-transit-gateway-attachment-id= options= tag-specifications* dry-run!
      create-transit-gateway-connect-peer @ transit-gateway-attachment-id= transit-gateway-address= peer-address= bgp-options= inside-cidr-blocks* tag-specifications* dry-run!
      create-transit-gateway-metering-policy @ transit-gateway-id= middlebox-attachment-ids* tag-specifications* dry-run!
      create-transit-gateway-metering-policy-entry @ transit-gateway-metering-policy-id= policy-rule-number= source-transit-gateway-attachment-id= source-transit-gateway-attachment-type= source-cidr-block= source-port-range= destination-transit-gateway-attachment-id= destination-transit-gateway-attachment-type= destination-cidr-block= destination-port-range= protocol= metered-account= dry-run!
      create-transit-gateway-multicast-domain @ transit-gateway-id= options= tag-specifications* dry-run!
      create-transit-gateway-network-function-attachment @ transit-gateway-id= service-name= availability-zones* availability-zone-ids* tag-specifications* dry-run!
      create-transit-gateway-peering-attachment @ transit-gateway-id= peer-transit-gateway-id= peer-account-id= peer-region= options= tag-specifications* dry-run!
      create-transit-gateway-policy-table @ transit-gateway-id= tag-specifications* dry-run!
      create-transit-gateway-policy-table-entry @ transit-gateway-policy-table-id= policy-rule-number= policy-rule= target-route-table-id= dry-run!
      create-transit-gateway-prefix-list-reference @ transit-gateway-route-table-id= prefix-list-id= transit-gateway-attachment-id= blackhole! dry-run!
      create-transit-gateway-route @ destination-cidr-block= transit-gateway-route-table-id= transit-gateway-attachment-id= blackhole! dry-run!
      create-transit-gateway-route-table @ transit-gateway-id= tag-specifications* dry-run!
      create-transit-gateway-route-table-announcement @ transit-gateway-route-table-id= peering-attachment-id= tag-specifications* dry-run!
      create-transit-gateway-vpc-attachment @ transit-gateway-id= vpc-id= subnet-ids* options= tag-specifications* dry-run!
      create-verified-access-endpoint @ verified-access-group-id= endpoint-type= attachment-type= domain-certificate-arn= application-domain= endpoint-domain-prefix= security-group-ids* load-balancer-options= network-interface-options= description= policy-document= tag-specifications* client-token= dry-run! sse-specification= rds-options= cidr-options=
      create-verified-access-group @ verified-access-instance-id= description= policy-document= tag-specifications* client-token= dry-run! sse-specification=
      create-verified-access-instance @ description= tag-specifications* client-token= dry-run! fips-enabled! cidr-endpoints-custom-sub-domain=
      create-verified-access-trust-provider @ trust-provider-type= user-trust-provider-type= device-trust-provider-type= oidc-options= device-options= policy-reference-name= description= tag-specifications* client-token= dry-run! sse-specification= native-application-oidc-options=
      create-virtual-edge-network-gateway @ client-token= dry-run! secondary-network-id= tag-specifications*
      create-virtual-edge-network-gateway-allowed-advertisement @ virtual-edge-network-gateway-id= dry-run! ipam-pool-id= ipv4-cidr-block= ipv4-netmask-length= ipv6-cidr-block= ipv6-netmask-length= types*
      create-virtual-edge-network-gateway-route-table @ client-token= virtual-edge-network-gateway-id= address-type= dry-run! tag-specifications*
      create-virtual-edge-network-gateway-route-table-association @ bgp-options= client-token= virtual-edge-network-gateway-route-table-id= dry-run! secondary-subnet-id= tag-specifications*
      create-virtual-edge-network-gateway-routes @ virtual-edge-network-gateway-route-table-id= dry-run! routes*
      create-virtual-edge-network-route-server-peer @ client-token= amazon-side-asn= bgp-options= dry-run! ipv4-peer-address-range= ipv6-peer-address-range= secondary-subnet-id= tag-specifications* route-server-endpoint=
      create-volume @ availability-zone= availability-zone-id= encrypted! iops= kms-key-id= outpost-arn= size= snapshot-id= volume-type= tag-specifications* multi-attach-enabled! throughput= client-token= volume-placement= volume-initialization-rate= operator= multi-availability-zone-configuration= trim-on-attach= dry-run!
      create-vpc @ cidr-block= ipv6-pool= ipv6-cidr-block= ipv4-ipam-pool-id= ipv4-netmask-length= ipv6-ipam-pool-id= ipv6-netmask-length= ipv6-cidr-block-network-border-group= vpc-encryption-control= tag-specifications* dry-run! instance-tenancy= amazon-provided-ipv6-cidr-block!
      create-vpc-block-public-access-exclusion @ dry-run! subnet-id= vpc-id= internet-gateway-exclusion-mode= tag-specifications*
      create-vpc-encryption-control @ dry-run! vpc-id= tag-specifications*
      create-vpc-endpoint @ dry-run! vpc-endpoint-type= vpc-id= service-name= policy-document= route-table-ids* subnet-ids* security-group-ids* ip-address-type= dns-options= client-token= private-dns-enabled! tag-specifications* subnet-configurations* service-network-arn= resource-configuration-arn= service-region=
      create-vpc-endpoint-connection-notification @ dry-run! service-id= vpc-endpoint-id= connection-notification-arn= connection-events* client-token=
      create-vpc-endpoint-service-configuration @ dry-run! acceptance-required! private-dns-name= network-load-balancer-arns* gateway-load-balancer-arns* supported-ip-address-types* supported-regions* client-token= tag-specifications*
      create-vpc-peering-connection @ peer-region= tag-specifications* requester-peering-connection-options= dry-run! vpc-id= peer-vpc-id= peer-owner-id=
      create-vpn-concentrator @ type= transit-gateway-id= tag-specifications* dry-run!
      create-vpn-connection @ customer-gateway-id= type= vpn-gateway-id= transit-gateway-id= vpn-concentrator-id= tag-specifications* pre-shared-key-storage= dry-run! options=
      create-vpn-connection-route @ destination-cidr-block= vpn-connection-id=
      create-vpn-gateway @ availability-zone= type= tag-specifications* amazon-side-asn= dry-run!
      delete-application-status-check @ application-status-check-id= client-token= dry-run!
      delete-capacity-manager-data-export @ capacity-manager-data-export-id= dry-run!
      delete-carrier-gateway @ carrier-gateway-id= dry-run!
      delete-client-vpn-endpoint @ client-vpn-endpoint-id= dry-run!
      delete-client-vpn-endpoint-authorization-policy @ client-vpn-endpoint-id= dry-run!
      delete-client-vpn-route @ client-vpn-endpoint-id= target-vpc-subnet-id= destination-cidr-block= dry-run!
      delete-coip-cidr @ cidr= coip-pool-id= dry-run!
      delete-coip-pool @ coip-pool-id= dry-run!
      delete-customer-gateway @ customer-gateway-id= dry-run!
      delete-dhcp-options @ dhcp-options-id= dry-run!
      delete-egress-only-internet-gateway @ dry-run! egress-only-internet-gateway-id=
      delete-fleets @ dry-run! fleet-ids* terminate-instances!
      delete-flow-logs @ dry-run! flow-log-ids*
      delete-fpga-image @ dry-run! fpga-image-id=
      delete-image-usage-report @ report-id= dry-run!
      delete-instance-connect-endpoint @ dry-run! instance-connect-endpoint-id=
      delete-instance-event-window @ dry-run! force-delete! instance-event-window-id=
      delete-internet-gateway @ dry-run! internet-gateway-id=
      delete-ipam @ dry-run! ipam-id= cascade!
      delete-ipam-external-resource-verification-token @ dry-run! ipam-external-resource-verification-token-id=
      delete-ipam-internet-registry-association @ dry-run! ipam-internet-registry-association-id=
      delete-ipam-policy @ dry-run! ipam-policy-id=
      delete-ipam-pool @ dry-run! ipam-pool-id= cascade!
      delete-ipam-prefix-list-resolver @ dry-run! ipam-prefix-list-resolver-id=
      delete-ipam-prefix-list-resolver-target @ dry-run! ipam-prefix-list-resolver-target-id=
      delete-ipam-resource-discovery @ dry-run! ipam-resource-discovery-id=
      delete-ipam-routing-policy-registration @ dry-run! ipam-internet-registry-association-id= cidr= force! client-token=
      delete-ipam-scope @ dry-run! ipam-scope-id=
      delete-key-pair @ key-name= key-pair-id= dry-run!
      delete-launch-template @ dry-run! launch-template-id= launch-template-name=
      delete-launch-template-versions @ dry-run! launch-template-id= launch-template-name= versions*
      delete-local-gateway-route @ destination-cidr-block= local-gateway-route-table-id= dry-run! destination-prefix-list-id=
      delete-local-gateway-route-table @ local-gateway-route-table-id= dry-run!
      delete-local-gateway-route-table-virtual-interface-group-association @ local-gateway-route-table-virtual-interface-group-association-id= dry-run!
      delete-local-gateway-route-table-vpc-association @ local-gateway-route-table-vpc-association-id= dry-run!
      delete-local-gateway-virtual-interface @ local-gateway-virtual-interface-id= dry-run!
      delete-local-gateway-virtual-interface-group @ local-gateway-virtual-interface-group-id= dry-run!
      delete-managed-prefix-list @ dry-run! prefix-list-id=
      delete-metric-category @ metric-category-id= dry-run!
      delete-nat-gateway @ dry-run! nat-gateway-id=
      delete-network-acl @ dry-run! network-acl-id=
      delete-network-acl-entry @ dry-run! network-acl-id= rule-number= egress ingress
      delete-network-insights-access-scope @ dry-run! network-insights-access-scope-id=
      delete-network-insights-access-scope-analysis @ network-insights-access-scope-analysis-id= dry-run!
      delete-network-insights-analysis @ dry-run! network-insights-analysis-id=
      delete-network-insights-path @ dry-run! network-insights-path-id=
      delete-network-interface @ dry-run! network-interface-id=
      delete-network-interface-permission @ network-interface-permission-id= force! dry-run!
      delete-networking-flex-cost-allocation-policies @ fca-policy-ids* dry-run!
      delete-placement-group @ dry-run! group-name=
      delete-public-ipv4-pool @ dry-run! pool-id= network-border-group=
      delete-queued-reserved-instances @ dry-run! reserved-instances-ids*
      delete-route @ destination-prefix-list-id= dry-run! route-table-id= destination-cidr-block= destination-ipv6-cidr-block=
      delete-route-server @ route-server-id= dry-run!
      delete-route-server-endpoint @ route-server-endpoint-id= dry-run!
      delete-route-server-peer @ route-server-peer-id= dry-run!
      delete-route-table @ dry-run! route-table-id=
      delete-secondary-network @ client-token= dry-run! secondary-network-id=
      delete-secondary-network-acl @ client-token= dry-run! secondary-network-acl-id=
      delete-secondary-network-acl-association @ client-token= dry-run! secondary-network-acl-association-id=
      delete-secondary-network-acl-entries @ dry-run! entries* secondary-network-acl-id=
      delete-secondary-subnet @ client-token= dry-run! secondary-subnet-id=
      delete-security-group @ group-id= group-name= dry-run!
      delete-snapshot @ snapshot-id= dry-run!
      delete-spot-datafeed-subscription @ dry-run!
      delete-subnet @ subnet-id= dry-run!
      delete-subnet-cidr-reservation @ subnet-cidr-reservation-id= dry-run!
      delete-tags @ dry-run! resources* tags*
      delete-traffic-mirror-filter @ traffic-mirror-filter-id= dry-run!
      delete-traffic-mirror-filter-rule @ traffic-mirror-filter-rule-id= dry-run!
      delete-traffic-mirror-session @ traffic-mirror-session-id= dry-run!
      delete-traffic-mirror-target @ traffic-mirror-target-id= dry-run!
      delete-transit-gateway @ transit-gateway-id= dry-run!
      delete-transit-gateway-client-vpn-attachment @ transit-gateway-attachment-id= dry-run!
      delete-transit-gateway-connect @ transit-gateway-attachment-id= dry-run!
      delete-transit-gateway-connect-peer @ transit-gateway-connect-peer-id= dry-run!
      delete-transit-gateway-metering-policy @ transit-gateway-metering-policy-id= dry-run!
      delete-transit-gateway-metering-policy-entry @ transit-gateway-metering-policy-id= policy-rule-number= dry-run!
      delete-transit-gateway-multicast-domain @ transit-gateway-multicast-domain-id= dry-run!
      delete-transit-gateway-network-function-attachment @ transit-gateway-attachment-id= dry-run!
      delete-transit-gateway-peering-attachment @ transit-gateway-attachment-id= dry-run!
      delete-transit-gateway-policy-table @ transit-gateway-policy-table-id= dry-run!
      delete-transit-gateway-policy-table-entry @ transit-gateway-policy-table-id= policy-rule-number= dry-run!
      delete-transit-gateway-prefix-list-reference @ transit-gateway-route-table-id= prefix-list-id= dry-run!
      delete-transit-gateway-route @ transit-gateway-route-table-id= destination-cidr-block= dry-run!
      delete-transit-gateway-route-table @ transit-gateway-route-table-id= dry-run!
      delete-transit-gateway-route-table-announcement @ transit-gateway-route-table-announcement-id= dry-run!
      delete-transit-gateway-vpc-attachment @ transit-gateway-attachment-id= dry-run!
      delete-verified-access-endpoint @ verified-access-endpoint-id= client-token= dry-run!
      delete-verified-access-group @ verified-access-group-id= client-token= dry-run!
      delete-verified-access-instance @ verified-access-instance-id= dry-run! client-token=
      delete-verified-access-trust-provider @ verified-access-trust-provider-id= dry-run! client-token=
      delete-virtual-edge-network-gateway @ client-token= virtual-edge-network-gateway-id= dry-run!
      delete-virtual-edge-network-gateway-allowed-advertisement @ virtual-edge-network-gateway-id= dry-run! ipv4-cidr-block= ipv6-cidr-block=
      delete-virtual-edge-network-gateway-route-table @ client-token= virtual-edge-network-gateway-route-table-id= dry-run!
      delete-virtual-edge-network-gateway-route-table-association @ client-token= virtual-edge-network-gateway-route-table-association-id= dry-run!
      delete-virtual-edge-network-gateway-routes @ virtual-edge-network-gateway-route-table-id= dry-run! ipv4-destination-cidr-blocks* ipv6-destination-cidr-blocks*
      delete-virtual-edge-network-route-server-peer @ client-token= virtual-edge-network-route-server-peer-id= dry-run!
      delete-volume @ volume-id= dry-run!
      delete-vpc @ vpc-id= dry-run!
      delete-vpc-block-public-access-exclusion @ dry-run! exclusion-id=
      delete-vpc-encryption-control @ dry-run! vpc-encryption-control-id=
      delete-vpc-endpoint-connection-notifications @ dry-run! connection-notification-ids*
      delete-vpc-endpoint-service-configurations @ dry-run! service-ids*
      delete-vpc-endpoints @ dry-run! vpc-endpoint-ids*
      delete-vpc-peering-connection @ dry-run! vpc-peering-connection-id=
      delete-vpn-concentrator @ vpn-concentrator-id= dry-run!
      delete-vpn-connection @ vpn-connection-id= dry-run!
      delete-vpn-connection-route @ destination-cidr-block= vpn-connection-id=
      delete-vpn-gateway @ vpn-gateway-id= dry-run!
      deprovision-byoip-cidr @ cidr= dry-run!
      deprovision-ipam-byoasn @ dry-run! ipam-id= asn=
      deprovision-ipam-pool-cidr @ dry-run! ipam-pool-id= cidr=
      deprovision-public-ipv4-pool-cidr @ dry-run! pool-id= cidr=
      deregister-image @ image-id= delete-associated-snapshots! dry-run!
      deregister-instance-event-notification-attributes @ dry-run! instance-tag-attribute=
      deregister-transit-gateway-multicast-group-members @ transit-gateway-multicast-domain-id= group-ip-address= network-interface-ids* dry-run!
      deregister-transit-gateway-multicast-group-sources @ transit-gateway-multicast-domain-id= group-ip-address= network-interface-ids* dry-run!
      describe-account-attributes @ dry-run! attribute-names*
      describe-account-vpc-encryption-control @ dry-run!
      describe-address-transfers @ allocation-ids* dry-run! starting-token= page-size= max-items=
      describe-addresses @ public-ips* dry-run! filters* allocation-ids*
      describe-addresses-attribute @ allocation-ids* attribute= dry-run! starting-token= page-size= max-items=
      describe-aggregate-id-format @ dry-run!
      describe-application-status @ instance-ids* filters* max-results= next-token= dry-run!
      describe-application-status-check-associations @ application-status-check-ids* filters* max-results= next-token= dry-run!
      describe-application-status-checks @ application-status-check-ids* filters* max-results= next-token= include-all! dry-run!
      describe-availability-zones @ zone-names* zone-ids* all-availability-zones! dry-run! filters*
      describe-aws-network-performance-metric-subscriptions @ filters* dry-run! starting-token= page-size= max-items=
      describe-bundle-tasks @ bundle-ids* dry-run! filters*
      describe-byoip-cidrs @ dry-run! starting-token= page-size= max-items=
      describe-capacity-block-extension-history @ capacity-reservation-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-capacity-block-extension-offerings @ dry-run! capacity-block-extension-duration-hours= capacity-reservation-id= starting-token= page-size= max-items=
      describe-capacity-block-offerings @ dry-run! instance-type= instance-count= start-date-range= end-date-range= capacity-duration-hours= ultraserver-type= ultraserver-count= all-availability-zones! instance-type-preferences* starting-token= page-size= max-items=
      describe-capacity-block-status @ capacity-block-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-capacity-blocks @ capacity-block-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-capacity-manager-data-exports @ capacity-manager-data-export-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-capacity-reservation-billing-requests @ capacity-reservation-ids* role= filters* dry-run! starting-token= page-size= max-items=
      describe-capacity-reservation-cancellation-quotes @ capacity-reservation-cancellation-quote-ids* max-results= next-token= dry-run! filters*
      describe-capacity-reservation-date-change-quotes @ capacity-reservation-modification-quote-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-capacity-reservation-fleets @ capacity-reservation-fleet-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-capacity-reservation-topology @ dry-run! next-token= max-results= capacity-reservation-ids* filters*
      describe-capacity-reservations @ capacity-reservation-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-carrier-gateways @ carrier-gateway-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-classic-link-instances @ dry-run! instance-ids* filters* starting-token= page-size= max-items=
      describe-client-vpn-authorization-rules @ client-vpn-endpoint-id= dry-run! filters* starting-token= page-size= max-items=
      describe-client-vpn-connections @ client-vpn-endpoint-id= filters* dry-run! starting-token= page-size= max-items=
      describe-client-vpn-endpoints @ client-vpn-endpoint-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-client-vpn-routes @ client-vpn-endpoint-id= filters* dry-run! starting-token= page-size= max-items=
      describe-client-vpn-target-networks @ client-vpn-endpoint-id= association-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-coip-pools @ pool-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-conversion-tasks @ dry-run! conversion-task-ids*
      describe-customer-gateways @ customer-gateway-ids* filters* dry-run!
      describe-declarative-policies-reports @ dry-run! next-token= max-results= report-ids*
      describe-dhcp-options @ dhcp-options-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-egress-only-internet-gateways @ dry-run! egress-only-internet-gateway-ids* filters* starting-token= page-size= max-items=
      describe-elastic-gpus @ elastic-gpu-ids* dry-run! filters* max-results= next-token=
      describe-export-image-tasks @ dry-run! filters* export-image-task-ids* starting-token= page-size= max-items=
      describe-export-tasks @ filters* export-task-ids*
      describe-fast-launch-images @ image-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-fast-snapshot-restores @ filters* dry-run! starting-token= page-size= max-items=
      describe-fleet-history @ dry-run! event-type= max-results= next-token= fleet-id= start-time=
      describe-fleet-instances @ dry-run! max-results= next-token= fleet-id= filters*
      describe-fleets @ dry-run! fleet-ids* filters* starting-token= page-size= max-items=
      describe-flow-logs @ dry-run! filter* flow-log-ids* starting-token= page-size= max-items=
      describe-fpga-image-attribute @ dry-run! fpga-image-id= attribute=
      describe-fpga-images @ dry-run! fpga-image-ids* owners* filters* starting-token= page-size= max-items=
      describe-host-reservation-offerings @ filter* max-duration= min-duration= offering-id= starting-token= page-size= max-items=
      describe-host-reservations @ filter* host-reservation-id-set* starting-token= page-size= max-items=
      describe-hosts @ host-ids* filter* starting-token= page-size= max-items=
      describe-iam-instance-profile-associations @ association-ids* filters* starting-token= page-size= max-items=
      describe-id-format @ resource=
      describe-identity-id-format @ resource= principal-arn=
      describe-image-attribute @ attribute= image-id= dry-run!
      describe-image-references @ image-ids* include-all-resource-types! resource-types* dry-run! starting-token= page-size= max-items=
      describe-image-usage-report-entries @ image-ids* report-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-image-usage-reports @ image-ids* report-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-images @ executable-users* image-ids* owners* include-deprecated! include-disabled! dry-run! filters* starting-token= page-size= max-items=
      describe-import-image-tasks @ dry-run! filters* import-task-ids* starting-token= page-size= max-items=
      describe-import-snapshot-tasks @ dry-run! filters* import-task-ids* starting-token= page-size= max-items=
      describe-instance-attribute @ dry-run! instance-id= attribute=
      describe-instance-connect-endpoints @ dry-run! filters* instance-connect-endpoint-ids* starting-token= page-size= max-items=
      describe-instance-credit-specifications @ dry-run! filters* instance-ids* starting-token= page-size= max-items=
      describe-instance-event-notification-attributes @ dry-run!
      describe-instance-event-windows @ dry-run! instance-event-window-ids* filters* starting-token= page-size= max-items=
      describe-instance-image-metadata @ filters* instance-ids* dry-run! starting-token= page-size= max-items=
      describe-instance-sql-ha-history-states @ instance-ids* start-time= end-time= next-token= max-results= filters* dry-run!
      describe-instance-sql-ha-states @ instance-ids* next-token= max-results= filters* dry-run!
      describe-instance-status @ instance-ids* include-managed-resources! dry-run! filters* include-all-instances! starting-token= page-size= max-items=
      describe-instance-topology @ dry-run! instance-ids* group-names* filters* starting-token= page-size= max-items=
      describe-instance-type-offerings @ dry-run! location-type= filters* starting-token= page-size= max-items=
      describe-instance-types @ dry-run! instance-types* filters* include-unsupported-in-region! starting-token= page-size= max-items=
      describe-instances @ instance-ids* include-managed-resources! dry-run! filters* starting-token= page-size= max-items=
      describe-internet-gateways @ dry-run! internet-gateway-ids* filters* starting-token= page-size= max-items=
      describe-ipam-byoasn @ dry-run! max-results= next-token=
      describe-ipam-external-resource-verification-tokens @ dry-run! filters* next-token= max-results= ipam-external-resource-verification-token-ids*
      describe-ipam-internet-registry-associations @ dry-run! ipam-internet-registry-association-ids* max-results= next-token= filters*
      describe-ipam-policies @ dry-run! filters* max-results= next-token= ipam-policy-ids*
      describe-ipam-pool-allocations @ dry-run! ipam-pool-allocation-ids* filters* starting-token= page-size= max-items=
      describe-ipam-pools @ dry-run! filters* ipam-pool-ids* starting-token= page-size= max-items=
      describe-ipam-prefix-list-resolver-targets @ dry-run! filters* ipam-prefix-list-resolver-target-ids* ipam-prefix-list-resolver-id= starting-token= page-size= max-items=
      describe-ipam-prefix-list-resolvers @ dry-run! filters* ipam-prefix-list-resolver-ids* starting-token= page-size= max-items=
      describe-ipam-resource-discoveries @ dry-run! ipam-resource-discovery-ids* filters* starting-token= page-size= max-items=
      describe-ipam-resource-discovery-associations @ dry-run! ipam-resource-discovery-association-ids* filters* starting-token= page-size= max-items=
      describe-ipam-scopes @ dry-run! filters* ipam-scope-ids* starting-token= page-size= max-items=
      describe-ipams @ dry-run! filters* ipam-ids* starting-token= page-size= max-items=
      describe-ipv6-pools @ pool-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-key-pairs @ key-names* key-pair-ids* include-public-key! dry-run! filters*
      describe-launch-template-versions @ dry-run! launch-template-id= launch-template-name= versions* min-version= max-version= filters* resolve-alias! include-managed-resources! starting-token= page-size= max-items=
      describe-launch-templates @ dry-run! launch-template-ids* launch-template-names* filters* include-managed-resources! starting-token= page-size= max-items=
      describe-local-gateway-route-table-virtual-interface-group-associations @ local-gateway-route-table-virtual-interface-group-association-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-local-gateway-route-table-vpc-associations @ local-gateway-route-table-vpc-association-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-local-gateway-route-tables @ local-gateway-route-table-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-local-gateway-virtual-interface-groups @ local-gateway-virtual-interface-group-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-local-gateway-virtual-interfaces @ local-gateway-virtual-interface-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-local-gateways @ local-gateway-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-locked-snapshots @ filters* max-results= next-token= snapshot-ids* dry-run!
      describe-mac-hosts @ filters* host-ids* starting-token= page-size= max-items=
      describe-mac-modification-tasks @ dry-run! filters* mac-modification-task-ids* starting-token= page-size= max-items=
      describe-managed-prefix-lists @ dry-run! filters* prefix-list-ids* starting-token= page-size= max-items=
      describe-metric-categories @ metric-category-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-moving-addresses @ dry-run! public-ips* filters* starting-token= page-size= max-items=
      describe-nat-gateways @ dry-run! filter* nat-gateway-ids* starting-token= page-size= max-items=
      describe-network-acls @ dry-run! network-acl-ids* filters* starting-token= page-size= max-items=
      describe-network-insights-access-scope-analyses @ network-insights-access-scope-analysis-ids* network-insights-access-scope-id= analysis-start-time-begin= analysis-start-time-end= filters* dry-run! starting-token= page-size= max-items=
      describe-network-insights-access-scopes @ network-insights-access-scope-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-network-insights-analyses @ network-insights-analysis-ids* network-insights-path-id= analysis-start-time= analysis-end-time= filters* dry-run! starting-token= page-size= max-items=
      describe-network-insights-paths @ network-insights-path-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-network-interface-attribute @ dry-run! network-interface-id= attribute=
      describe-network-interface-permissions @ network-interface-permission-ids* filters* starting-token= page-size= max-items=
      describe-network-interfaces @ include-managed-resources! dry-run! network-interface-ids* filters* starting-token= page-size= max-items=
      describe-networking-flex-cost-allocation-policies @ fca-policy-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-networking-flex-cost-allocation-policy-associations @ fca-policy-association-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-outpost-lags @ outpost-lag-ids* filters* max-results= next-token= dry-run!
      describe-placement-groups @ group-ids* dry-run! group-names* filters*
      describe-prefix-lists @ dry-run! filters* prefix-list-ids* starting-token= page-size= max-items=
      describe-principal-id-format @ dry-run! resources* starting-token= page-size= max-items=
      describe-public-ipv4-pools @ pool-ids* filters* starting-token= page-size= max-items=
      describe-regions @ region-names* all-regions! dry-run! filters*
      describe-replace-root-volume-tasks @ replace-root-volume-task-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-reserved-instances @ offering-class= reserved-instances-ids* dry-run! filters* offering-type=
      describe-reserved-instances-listings @ reserved-instances-id= reserved-instances-listing-id= filters*
      describe-reserved-instances-modifications @ reserved-instances-modification-ids* filters* starting-token= max-items=
      describe-reserved-instances-offerings @ availability-zone= include-marketplace! instance-type= max-duration= max-instance-count= min-duration= offering-class= product-description= reserved-instances-offering-ids* availability-zone-id= dry-run! filters* instance-tenancy= offering-type= starting-token= page-size= max-items=
      describe-route-server-endpoints @ route-server-endpoint-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-route-server-peers @ route-server-peer-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-route-servers @ route-server-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-route-tables @ dry-run! route-table-ids* filters* starting-token= page-size= max-items=
      describe-scheduled-instance-availability @ dry-run! filters* first-slot-start-time-range= max-slot-duration-in-hours= min-slot-duration-in-hours= recurrence= starting-token= page-size= max-items=
      describe-scheduled-instances @ dry-run! filters* scheduled-instance-ids* slot-start-time-range= starting-token= page-size= max-items=
      describe-secondary-interfaces @ dry-run! filters* secondary-interface-ids* starting-token= page-size= max-items=
      describe-secondary-network-acl-associations @ dry-run! filters* secondary-network-acl-association-ids* starting-token= page-size= max-items=
      describe-secondary-network-acl-entries @ dry-run! filters* starting-token= page-size= max-items=
      describe-secondary-network-acls @ dry-run! filters* secondary-network-acl-ids* starting-token= page-size= max-items=
      describe-secondary-networks @ dry-run! filters* secondary-network-ids* starting-token= page-size= max-items=
      describe-secondary-subnets @ dry-run! filters* secondary-subnet-ids* starting-token= page-size= max-items=
      describe-security-group-references @ dry-run! group-id*
      describe-security-group-rules @ filters* security-group-rule-ids* dry-run! starting-token= page-size= max-items=
      describe-security-group-vpc-associations @ filters* dry-run! starting-token= page-size= max-items=
      describe-security-groups @ group-ids* group-names* dry-run! filters* starting-token= page-size= max-items=
      describe-service-link-virtual-interfaces @ service-link-virtual-interface-ids* filters* max-results= next-token= dry-run!
      describe-snapshot-attribute @ attribute= snapshot-id= dry-run!
      describe-snapshot-tier-status @ filters* dry-run! starting-token= page-size= max-items=
      describe-snapshots @ owner-ids* restorable-by-user-ids* snapshot-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-spot-datafeed-subscription @ dry-run!
      describe-spot-fleet-instances @ dry-run! spot-fleet-request-id= starting-token= page-size= max-items=
      describe-spot-fleet-request-history @ dry-run! spot-fleet-request-id= event-type= start-time= next-token= max-results=
      describe-spot-fleet-requests @ dry-run! spot-fleet-request-ids* starting-token= page-size= max-items=
      describe-spot-instance-requests @ dry-run! spot-instance-request-ids* filters* starting-token= page-size= max-items=
      describe-spot-price-history @ availability-zone-id= dry-run! start-time= end-time= instance-types* product-descriptions* filters* availability-zone= starting-token= page-size= max-items=
      describe-stale-security-groups @ dry-run! vpc-id= starting-token= page-size= max-items=
      describe-store-image-tasks @ image-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-subnets @ filters* subnet-ids* dry-run! starting-token= page-size= max-items=
      describe-tags @ dry-run! filters* starting-token= page-size= max-items=
      describe-traffic-mirror-filter-rules @ traffic-mirror-filter-rule-ids* traffic-mirror-filter-id= dry-run! filters* max-results= next-token=
      describe-traffic-mirror-filters @ traffic-mirror-filter-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-traffic-mirror-sessions @ traffic-mirror-session-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-traffic-mirror-targets @ traffic-mirror-target-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-transit-gateway-attachments @ transit-gateway-attachment-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-transit-gateway-connect-peers @ transit-gateway-connect-peer-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-transit-gateway-connects @ transit-gateway-attachment-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-transit-gateway-metering-policies @ transit-gateway-metering-policy-ids* filters* max-results= next-token= dry-run!
      describe-transit-gateway-multicast-domains @ transit-gateway-multicast-domain-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-transit-gateway-network-function-attachments @ transit-gateway-attachment-ids* filters* max-results= next-token= dry-run!
      describe-transit-gateway-peering-attachments @ transit-gateway-attachment-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-transit-gateway-policy-tables @ transit-gateway-policy-table-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-transit-gateway-route-table-announcements @ transit-gateway-route-table-announcement-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-transit-gateway-route-tables @ transit-gateway-route-table-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-transit-gateway-vpc-attachments @ transit-gateway-attachment-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-transit-gateways @ transit-gateway-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-trunk-interface-associations @ association-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-verified-access-endpoints @ verified-access-endpoint-ids* verified-access-instance-id= verified-access-group-id= filters* dry-run! starting-token= page-size= max-items=
      describe-verified-access-groups @ verified-access-group-ids* verified-access-instance-id= filters* dry-run! starting-token= page-size= max-items=
      describe-verified-access-instance-logging-configurations @ verified-access-instance-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-verified-access-instances @ verified-access-instance-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-verified-access-trust-providers @ verified-access-trust-provider-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-virtual-edge-network-gateway-allowed-advertisements @ dry-run! filters* starting-token= page-size= max-items=
      describe-virtual-edge-network-gateway-route-table-associations @ virtual-edge-network-gateway-route-table-association-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-virtual-edge-network-gateway-route-table-fib @ virtual-edge-network-gateway-route-table-id= dry-run! filters* starting-token= page-size= max-items=
      describe-virtual-edge-network-gateway-route-table-rib @ virtual-edge-network-gateway-route-table-id= dry-run! filters* starting-token= page-size= max-items=
      describe-virtual-edge-network-gateway-route-tables @ virtual-edge-network-gateway-route-table-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-virtual-edge-network-gateway-routes @ dry-run! filters* starting-token= page-size= max-items=
      describe-virtual-edge-network-gateways @ virtual-edge-network-gateway-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-virtual-edge-network-route-server-peers @ virtual-edge-network-route-server-peer-ids* dry-run! filters* starting-token= page-size= max-items=
      describe-volume-attribute @ attribute= volume-id= dry-run!
      describe-volume-status @ volume-ids* include-managed-resources! dry-run! filters* starting-token= page-size= max-items=
      describe-volumes @ volume-ids* include-managed-resources! dry-run! filters* starting-token= page-size= max-items=
      describe-volumes-modifications @ dry-run! volume-ids* filters* include-managed-resources! starting-token= page-size= max-items=
      describe-vpc-attribute @ attribute= vpc-id= dry-run!
      describe-vpc-block-public-access-exclusions @ dry-run! filters* exclusion-ids* next-token= max-results=
      describe-vpc-block-public-access-options @ dry-run!
      describe-vpc-classic-link @ dry-run! vpc-ids* filters*
      describe-vpc-classic-link-dns-support @ vpc-ids* starting-token= page-size= max-items=
      describe-vpc-encryption-controls @ dry-run! filters* vpc-encryption-control-ids* vpc-ids* next-token= max-results=
      describe-vpc-endpoint-associations @ dry-run! vpc-endpoint-ids* filters* max-results= next-token=
      describe-vpc-endpoint-connection-notifications @ dry-run! connection-notification-id= filters* starting-token= page-size= max-items=
      describe-vpc-endpoint-connections @ dry-run! filters* starting-token= page-size= max-items=
      describe-vpc-endpoint-service-configurations @ dry-run! service-ids* filters* starting-token= page-size= max-items=
      describe-vpc-endpoint-service-permissions @ dry-run! service-id= filters* starting-token= page-size= max-items=
      describe-vpc-endpoint-services @ dry-run! service-names* filters* service-regions* starting-token= page-size= max-items=
      describe-vpc-endpoints @ dry-run! vpc-endpoint-ids* filters* starting-token= page-size= max-items=
      describe-vpc-peering-connections @ dry-run! vpc-peering-connection-ids* filters* starting-token= page-size= max-items=
      describe-vpcs @ filters* vpc-ids* dry-run! starting-token= page-size= max-items=
      describe-vpn-concentrators @ vpn-concentrator-ids* filters* dry-run! starting-token= page-size= max-items=
      describe-vpn-connections @ filters* vpn-connection-ids* dry-run!
      describe-vpn-gateways @ filters* vpn-gateway-ids* dry-run!
      detach-classic-link-vpc @ dry-run! instance-id= vpc-id=
      detach-image-watermark @ image-id= watermark-key= dry-run!
      detach-internet-gateway @ dry-run! internet-gateway-id= vpc-id=
      detach-network-interface @ dry-run! attachment-id= force!
      detach-verified-access-trust-provider @ verified-access-instance-id= verified-access-trust-provider-id= client-token= dry-run!
      detach-volume @ device= force! instance-id= volume-id= dry-run!
      detach-vpn-gateway @ vpc-id= vpn-gateway-id= dry-run!
      disable-address-transfer @ allocation-id= dry-run!
      disable-allowed-images-settings @ dry-run!
      disable-application-status-check-suppression @ instance-ids* client-token= dry-run!
      disable-aws-network-performance-metric-subscription @ source= destination= metric= statistic= dry-run!
      disable-aws-organizations-feature @ feature= dry-run!
      disable-aws-organizations-management @ dry-run!
      disable-capacity-manager @ dry-run! client-token=
      disable-ebs-encryption-by-default @ dry-run!
      disable-fast-launch @ image-id= force! dry-run!
      disable-fast-snapshot-restores @ availability-zones* availability-zone-ids* source-snapshot-ids* dry-run!
      disable-image @ image-id= dry-run!
      disable-image-block-public-access @ dry-run!
      disable-image-deprecation @ image-id= dry-run!
      disable-image-deregistration-protection @ image-id= dry-run!
      disable-instance-sql-ha-standby-detections @ instance-ids* dry-run!
      disable-ipam-organization-admin-account @ dry-run! delegated-admin-account-id=
      disable-ipam-policy @ dry-run! ipam-policy-id= organization-target-id=
      disable-route-server-propagation @ route-server-id= route-table-id= dry-run!
      disable-serial-console-access @ dry-run!
      disable-snapshot-block-public-access @ dry-run!
      disable-transit-gateway-route-table-propagation @ transit-gateway-route-table-id= transit-gateway-attachment-id= dry-run! transit-gateway-route-table-announcement-id=
      disable-vgw-route-propagation @ gateway-id= route-table-id= dry-run!
      disable-vpc-classic-link @ dry-run! vpc-id=
      disable-vpc-classic-link-dns-support @ vpc-id=
      disassociate-address @ association-id= public-ip= dry-run!
      disassociate-application-status-check @ application-status-check-id= target-tag-associations* instance-ids* client-token= dry-run!
      disassociate-capacity-reservation-billing-owner @ dry-run! capacity-reservation-id= unused-reservation-billing-owner-id=
      disassociate-client-vpn-target-network @ client-vpn-endpoint-id= association-id= dry-run!
      disassociate-enclave-certificate-iam-role @ certificate-arn= role-arn= dry-run!
      disassociate-iam-instance-profile @ association-id=
      disassociate-instance-event-window @ dry-run! instance-event-window-id= association-target=
      disassociate-ipam-byoasn @ dry-run! asn= cidr=
      disassociate-ipam-resource-discovery @ dry-run! ipam-resource-discovery-association-id=
      disassociate-kms-key-id @ snapshot-id= kms-key-id= dry-run!
      disassociate-nat-gateway-address @ nat-gateway-id= association-ids* max-drain-duration-seconds= dry-run!
      disassociate-networking-flex-cost-allocation-policy @ fca-policy-association-ids* dry-run!
      disassociate-route-server @ route-server-id= vpc-id= dry-run!
      disassociate-route-table @ dry-run! association-id=
      disassociate-security-group-vpc @ group-id= vpc-id= dry-run!
      disassociate-subnet-cidr-block @ association-id=
      disassociate-transit-gateway-multicast-domain @ transit-gateway-multicast-domain-id= transit-gateway-attachment-id= subnet-ids* dry-run!
      disassociate-transit-gateway-policy-table @ transit-gateway-policy-table-id= transit-gateway-attachment-id= dry-run!
      disassociate-transit-gateway-route-table @ transit-gateway-route-table-id= transit-gateway-attachment-id= dry-run!
      disassociate-trunk-interface @ association-id= client-token= dry-run!
      disassociate-vpc-cidr-block @ association-id=
      enable-address-transfer @ allocation-id= transfer-account-id= dry-run!
      enable-allowed-images-settings @ allowed-images-settings-state= dry-run!
      enable-application-status-check-suppression @ instance-ids* duration-seconds= client-token= dry-run!
      enable-aws-network-performance-metric-subscription @ source= destination= metric= statistic= dry-run!
      enable-aws-organizations-feature @ feature= dry-run!
      enable-aws-organizations-management @ dry-run! features*
      enable-capacity-manager @ organizations-access! dry-run! client-token=
      enable-ebs-encryption-by-default @ dry-run!
      enable-fast-launch @ image-id= resource-type= snapshot-configuration= launch-template= max-parallel-launches= dry-run!
      enable-fast-snapshot-restores @ availability-zones* availability-zone-ids* source-snapshot-ids* dry-run!
      enable-image @ image-id= dry-run!
      enable-image-block-public-access @ image-block-public-access-state= dry-run!
      enable-image-deprecation @ image-id= deprecate-at= dry-run!
      enable-image-deregistration-protection @ image-id= with-cooldown! dry-run!
      enable-instance-sql-ha-standby-detections @ instance-ids* sql-server-credentials= dry-run!
      enable-ipam-internet-registry-association @ dry-run! ipam-internet-registry-association-id= rpki-version= service-uri= child-handle= parent-handle= parent-bpki-ta= client-token=
      enable-ipam-organization-admin-account @ dry-run! delegated-admin-account-id=
      enable-ipam-policy @ dry-run! ipam-policy-id= organization-target-id=
      enable-reachability-analyzer-organization-sharing @ dry-run!
      enable-route-server-propagation @ route-server-id= route-table-id= dry-run!
      enable-serial-console-access @ dry-run!
      enable-snapshot-block-public-access @ state= dry-run!
      enable-transit-gateway-route-table-propagation @ transit-gateway-route-table-id= transit-gateway-attachment-id= dry-run! transit-gateway-route-table-announcement-id=
      enable-vgw-route-propagation @ gateway-id= route-table-id= dry-run!
      enable-volume-io @ dry-run! volume-id=
      enable-vpc-classic-link @ dry-run! vpc-id=
      enable-vpc-classic-link-dns-support @ vpc-id=
      export-client-vpn-client-certificate-revocation-list @ client-vpn-endpoint-id= dry-run!
      export-client-vpn-client-configuration @ client-vpn-endpoint-id= dry-run!
      export-image @ client-token= description= disk-image-format= dry-run! image-id= s3-export-location= role-name= tag-specifications*
      export-transit-gateway-routes @ transit-gateway-route-table-id= filters* s3-bucket= dry-run!
      export-verified-access-instance-client-configuration @ verified-access-instance-id= dry-run!
      failover-volumes @ volume-id= instance-id= source-active-availability-zone= source-active-availability-zone-id= dry-run!
      get-active-vpn-tunnel-status @ vpn-connection-id= vpn-tunnel-outside-ip-address= dry-run!
      get-allowed-images-settings @ dry-run!
      get-associated-enclave-certificate-iam-roles @ certificate-arn= dry-run!
      get-associated-ipv6-pool-cidrs @ pool-id= dry-run! starting-token= page-size= max-items=
      get-aws-network-performance-data @ data-queries* start-time= end-time= dry-run! starting-token= page-size= max-items=
      get-aws-organizations-feature-state @ feature= dry-run!
      get-capacity-manager-attributes @ dry-run!
      get-capacity-manager-metric-data @ metric-names* start-time= end-time= period= group-by* filter-by* dry-run! starting-token= page-size= max-items=
      get-capacity-manager-metric-dimensions @ group-by* filter-by* start-time= end-time= metric-names* dry-run! starting-token= page-size= max-items=
      get-capacity-manager-monitored-tag-keys @ dry-run! starting-token= page-size= max-items=
      get-capacity-manager-supportability-scores @ market-type= capacity-amount= capacity-unit= capacity-availability-zone-ids* instance-types* instance-requirements-with-metadata= dry-run!
      get-capacity-reservation-usage @ capacity-reservation-id= next-token= max-results= dry-run!
      get-client-vpn-endpoint-authorization-policy @ client-vpn-endpoint-id= dry-run!
      get-coip-pool-usage @ pool-id= filters* max-results= next-token= dry-run!
      get-console-output @ instance-id= latest! dry-run!
      get-console-screenshot @ dry-run! instance-id= wake-up!
      get-declarative-policies-report-summary @ dry-run! report-id=
      get-default-credit-specification @ dry-run! instance-family=
      get-ebs-default-kms-key-id @ dry-run!
      get-ebs-encryption-by-default @ dry-run!
      get-enabled-ipam-policy @ dry-run!
      get-flow-logs-integration-template @ dry-run! flow-log-id= config-delivery-s3-destination-arn= integrate-services=
      get-groups-for-capacity-reservation @ capacity-reservation-id= dry-run! starting-token= page-size= max-items=
      get-host-reservation-purchase-preview @ host-id-set* offering-id=
      get-image-ancestry @ image-id= dry-run!
      get-image-block-public-access-state @ dry-run!
      get-image-findings @ image-id= dry-run! starting-token= page-size= max-items=
      get-instance-metadata-defaults @ dry-run!
      get-instance-tpm-ek-pub @ instance-id= key-type= key-format= dry-run!
      get-instance-types-from-instance-requirements @ dry-run! architecture-types* virtualization-types* instance-requirements= context= starting-token= page-size= max-items=
      get-instance-uefi-data @ instance-id= dry-run!
      get-ipam-address-history @ dry-run! cidr= ipam-scope-id= vpc-id= start-time= end-time= starting-token= page-size= max-items=
      get-ipam-discovered-accounts @ dry-run! ipam-resource-discovery-id= discovery-region= filters* starting-token= page-size= max-items=
      get-ipam-discovered-public-addresses @ dry-run! ipam-resource-discovery-id= address-region= filters* next-token= max-results=
      get-ipam-discovered-resource-cidrs @ dry-run! ipam-resource-discovery-id= resource-region= filters* starting-token= page-size= max-items=
      get-ipam-discovered-routes @ dry-run! ipam-resource-discovery-id= resource-region= filters* next-token= max-results=
      get-ipam-internet-registry-association-asns @ dry-run! ipam-internet-registry-association-id= max-results= next-token= filters*
      get-ipam-internet-registry-association-cidrs @ dry-run! ipam-internet-registry-association-id= max-results= next-token= filters*
      get-ipam-policy-allocation-rules @ dry-run! ipam-policy-id= filters* locale= resource-type= max-results= next-token=
      get-ipam-policy-organization-targets @ dry-run! max-results= next-token= ipam-policy-id= filters*
      get-ipam-pool-allocations @ dry-run! ipam-pool-id= ipam-pool-allocation-id= filters* starting-token= page-size= max-items=
      get-ipam-pool-cidrs @ dry-run! ipam-pool-id= filters* starting-token= page-size= max-items=
      get-ipam-prefix-list-resolver-rules @ dry-run! ipam-prefix-list-resolver-id= filters* starting-token= page-size= max-items=
      get-ipam-prefix-list-resolver-version-entries @ dry-run! ipam-prefix-list-resolver-id= ipam-prefix-list-resolver-version= starting-token= page-size= max-items=
      get-ipam-prefix-list-resolver-versions @ dry-run! ipam-prefix-list-resolver-id= ipam-prefix-list-resolver-versions* filters* starting-token= page-size= max-items=
      get-ipam-resource-cidrs @ dry-run! filters* ipam-scope-id= ipam-pool-id= resource-id= resource-type= resource-tag= resource-owner= starting-token= page-size= max-items=
      get-ipam-route-origin-authorizations @ dry-run! ipam-internet-registry-association-id= cidr= max-results= next-token=
      get-ipam-route-protection-findings @ dry-run! ipam-id= filters* next-token= max-results=
      get-ipam-routing-policy-registration-deltas @ dry-run! ipam-internet-registry-association-id= delta-id= start-time= end-time= chronological-order= max-results= next-token=
      get-ipam-routing-policy-registrations @ dry-run! ipam-internet-registry-association-id= cidr= max-results= next-token=
      get-launch-template-data @ dry-run! instance-id=
      get-managed-prefix-list-associations @ dry-run! prefix-list-id= starting-token= page-size= max-items=
      get-managed-prefix-list-entries @ dry-run! prefix-list-id= target-version= starting-token= page-size= max-items=
      get-managed-resource-visibility @ dry-run!
      get-network-insights-access-scope-analysis-findings @ network-insights-access-scope-analysis-id= dry-run! starting-token= page-size= max-items=
      get-network-insights-access-scope-content @ network-insights-access-scope-id= dry-run!
      get-networking-flex-cost-allocation-policy-versions @ fca-policy-id= versions-to-include* dry-run!
      get-password-data @ instance-id= dry-run! priv-launch-key=
      get-reserved-instances-exchange-quote @ dry-run! reserved-instance-ids* target-configurations*
      get-route-server-associations @ route-server-id= dry-run!
      get-route-server-propagations @ route-server-id= route-table-id= dry-run!
      get-route-server-routing-database @ route-server-id= next-token= max-results= dry-run! filters*
      get-security-groups-for-vpc @ vpc-id= filters* dry-run! starting-token= page-size= max-items=
      get-serial-console-access-status @ dry-run!
      get-snapshot-block-public-access-state @ dry-run!
      get-spot-placement-scores @ instance-types* target-capacity= target-capacity-unit-type= single-availability-zone! region-names* instance-requirements-with-metadata= dry-run! include-local-zones! starting-token= page-size= max-items=
      get-subnet-cidr-reservations @ filters* subnet-id= dry-run! next-token= max-results=
      get-transit-gateway-attachment-nat-configuration @ transit-gateway-attachment-id= dry-run!
      get-transit-gateway-attachment-propagations @ transit-gateway-attachment-id= filters* dry-run! starting-token= page-size= max-items=
      get-transit-gateway-metering-policy-entries @ transit-gateway-metering-policy-id= filters* max-results= next-token= dry-run!
      get-transit-gateway-multicast-domain-associations @ transit-gateway-multicast-domain-id= filters* dry-run! starting-token= page-size= max-items=
      get-transit-gateway-policy-table-associations @ transit-gateway-policy-table-id= filters* dry-run! starting-token= page-size= max-items=
      get-transit-gateway-policy-table-entries @ transit-gateway-policy-table-id= filters* dry-run! starting-token= page-size= max-items=
      get-transit-gateway-prefix-list-references @ transit-gateway-route-table-id= filters* dry-run! starting-token= page-size= max-items=
      get-transit-gateway-route-table-associations @ transit-gateway-route-table-id= filters* dry-run! starting-token= page-size= max-items=
      get-transit-gateway-route-table-propagations @ transit-gateway-route-table-id= filters* dry-run! starting-token= page-size= max-items=
      get-verified-access-endpoint-policy @ verified-access-endpoint-id= dry-run!
      get-verified-access-endpoint-targets @ verified-access-endpoint-id= max-results= next-token= dry-run!
      get-verified-access-group-policy @ verified-access-group-id= dry-run!
      get-vpc-resources-blocking-encryption-enforcement @ vpc-id= max-results= next-token= dry-run!
      get-vpn-connection-device-sample-configuration @ vpn-connection-id= vpn-connection-device-type-id= internet-key-exchange-version= sample-type= dry-run!
      get-vpn-connection-device-types @ dry-run! starting-token= page-size= max-items=
      get-vpn-tunnel-replacement-status @ vpn-connection-id= vpn-tunnel-outside-ip-address= dry-run!
      import-client-vpn-client-certificate-revocation-list @ client-vpn-endpoint-id= certificate-revocation-list= dry-run!
      import-image @ architecture= client-data= client-token= description= disk-containers* dry-run! encrypted! hypervisor= kms-key-id= license-type= platform= role-name= license-specifications* tag-specifications* usage-operation= boot-mode=
      import-key-pair @ tag-specifications* dry-run! key-name= public-key-material=
      import-snapshot @ client-data= client-token= description= disk-container= dry-run! encrypted! kms-key-id= role-name= tag-specifications*
      list-images-in-recycle-bin @ image-ids* dry-run! starting-token= page-size= max-items=
      list-snapshots-in-recycle-bin @ snapshot-ids* dry-run! starting-token= page-size= max-items=
      list-volumes-in-recycle-bin @ volume-ids* dry-run! max-results= next-token=
      lock-snapshot @ snapshot-id= dry-run! lock-mode= cool-off-period= lock-duration= expiration-date=
      modify-account-vpc-encryption-control @ dry-run! mode= internet-gateway= egress-only-internet-gateway= nat-gateway= virtual-private-gateway= vpc-peering= lambda= vpc-lattice= elastic-file-system= global-accelerator= api-gateway-v2=
      modify-address-attribute @ allocation-id= domain-name= dry-run!
      modify-application-status-check @ application-status-check-id= aggregation= health-check-paths* protocol= port= path= device-index= ip-version= ip-scope= interval= timeout= failure-threshold= success-threshold= status-code-matcher= initialization-grace-period-seconds= client-token= dry-run!
      modify-availability-zone-group @ group-name= opt-in-status= dry-run!
      modify-capacity-reservation @ capacity-reservation-id= instance-count= end-date= end-date-type= accept! dry-run! additional-info= instance-match-criteria= accept-modification-terms! start-date= quote-id=
      modify-capacity-reservation-fleet @ capacity-reservation-fleet-id= total-target-capacity= end-date= dry-run! remove-end-date!
      modify-client-vpn-endpoint @ client-vpn-endpoint-id= server-certificate-arn= connection-log-options= dns-servers= vpn-port= description= split-tunnel! dry-run! security-group-ids* vpc-id= self-service-portal= client-connect-options= session-timeout-hours= client-login-banner-options= client-route-enforcement-options= disconnect-on-session-timeout! transit-gateway-configuration= device-posture-options=
      modify-client-vpn-endpoint-authorization-policy @ client-vpn-endpoint-id= policy-document= description= shadow-mode= client-token= dry-run!
      modify-default-credit-specification @ dry-run! instance-family= cpu-credits=
      modify-ebs-default-kms-key-id @ kms-key-id= dry-run!
      modify-fleet @ dry-run! excess-capacity-termination-policy= launch-template-configs* fleet-id= target-capacity-specification= context=
      modify-fpga-image-attribute @ dry-run! fpga-image-id= attribute= operation-type= user-ids* user-groups* product-codes* load-permission= description= name=
      modify-hosts @ host-recovery= instance-type= instance-family= host-maintenance= host-ids* auto-placement=
      modify-id-format @ resource= use-long-ids!
      modify-identity-id-format @ resource= use-long-ids! principal-arn=
      modify-image-attribute @ attribute= description= image-id= launch-permission= operation-type= product-codes* user-groups* user-ids* value= organization-arns* organizational-unit-arns* imds-support= dry-run!
      modify-instance-attribute @ source-dest-check! enclave-options= disable-api-stop! dry-run! instance-id= attribute= value= block-device-mappings* disable-api-termination! instance-type= kernel= ramdisk= user-data= instance-initiated-shutdown-behavior= groups* ebs-optimized! sriov-net-support= ena-support!
      modify-instance-capacity-reservation-attributes @ instance-id= capacity-reservation-specification= dry-run!
      modify-instance-connect-endpoint @ dry-run! instance-connect-endpoint-id= ip-address-type= security-group-ids* preserve-client-ip!
      modify-instance-cpu-options @ instance-id= core-count= threads-per-core= nested-virtualization= dry-run!
      modify-instance-credit-specification @ dry-run! client-token= instance-credit-specifications*
      modify-instance-event-start-time @ dry-run! instance-id= instance-event-id= not-before=
      modify-instance-event-window @ dry-run! name= instance-event-window-id= time-ranges* cron-expression=
      modify-instance-maintenance-options @ instance-id= auto-recovery= reboot-migration= dry-run!
      modify-instance-metadata-defaults @ http-tokens= http-put-response-hop-limit= http-endpoint= instance-metadata-tags= dry-run! http-tokens-enforced=
      modify-instance-metadata-options @ instance-id= http-tokens= http-put-response-hop-limit= http-endpoint= dry-run! http-protocol-ipv6= instance-metadata-tags=
      modify-instance-network-performance-options @ instance-id= bandwidth-weighting= dry-run!
      modify-instance-placement @ group-name= partition-number= host-resource-group-arn= group-id= instance-id= tenancy= affinity= host-id=
      modify-ipam @ dry-run! ipam-id= description= add-operating-regions* remove-operating-regions* tier= enable-private-gua! metered-account=
      modify-ipam-policy-allocation-rules @ dry-run! ipam-policy-id= locale= resource-type= allocation-rules*
      modify-ipam-pool @ dry-run! ipam-pool-id= description= auto-import! allocation-min-netmask-length= allocation-max-netmask-length= allocation-default-netmask-length= clear-allocation-default-netmask-length! add-allocation-resource-tags* remove-allocation-resource-tags*
      modify-ipam-pool-allocation @ dry-run! ipam-pool-allocation-id= description=
      modify-ipam-prefix-list-resolver @ dry-run! ipam-prefix-list-resolver-id= description= rules*
      modify-ipam-prefix-list-resolver-target @ dry-run! ipam-prefix-list-resolver-target-id= desired-version= track-latest-version! client-token=
      modify-ipam-resource-cidr @ dry-run! resource-id= resource-cidr= resource-region= current-ipam-scope-id= destination-ipam-scope-id= monitored!
      modify-ipam-resource-discovery @ dry-run! ipam-resource-discovery-id= description= add-operating-regions* remove-operating-regions* add-organizational-unit-exclusions* remove-organizational-unit-exclusions*
      modify-ipam-routing-policy-registration @ dry-run! ipam-internet-registry-association-id= cidr= asns* permit-more-specific-announcements! max-length= description= force! client-token=
      modify-ipam-scope @ dry-run! ipam-scope-id= description= external-authority-configuration= remove-external-authority-configuration!
      modify-launch-template @ dry-run! client-token= launch-template-id= launch-template-name= default-version=
      modify-local-gateway-route @ destination-cidr-block= local-gateway-route-table-id= local-gateway-virtual-interface-group-id= network-interface-id= dry-run! destination-prefix-list-id=
      modify-managed-prefix-list @ dry-run! prefix-list-id= current-version= prefix-list-name= add-entries* remove-entries* max-entries= ipam-prefix-list-resolver-sync-enabled!
      modify-managed-resource-visibility @ dry-run! default-visibility=
      modify-metric-category @ metric-category-id= metrics* dry-run!
      modify-network-interface-attribute @ ena-srd-specification= enable-primary-ipv6! connection-tracking-specification= associate-public-ip-address! associated-subnet-ids* dry-run! network-interface-id= description= source-dest-check! groups* attachment=
      modify-networking-flex-cost-allocation-policy @ fca-policy-id= nat-fca-policy-document= instance-fca-policy-document= pcx-fca-policy-document= show-back-enabled! description= client-token= dry-run!
      modify-private-dns-name-options @ dry-run! instance-id= private-dns-hostname-type= enable-resource-name-dns-a-record! enable-resource-name-dns-aaaa-record!
      modify-public-ip-dns-name-options @ network-interface-id= hostname-type= dry-run!
      modify-reserved-instances @ reserved-instances-ids* client-token= target-configurations*
      modify-route-server @ route-server-id= persist-routes= persist-routes-duration= sns-notifications-enabled! dry-run!
      modify-security-group-attribute @ group-id= max-rules= dry-run!
      modify-security-group-rules @ group-id= security-group-rules* dry-run!
      modify-snapshot-attribute @ attribute= create-volume-permission= group-names* operation-type= snapshot-id= user-ids* dry-run!
      modify-snapshot-tier @ snapshot-id= storage-tier= dry-run!
      modify-spot-fleet-request @ launch-template-configs* on-demand-target-capacity= context= spot-fleet-request-id= target-capacity= excess-capacity-termination-policy=
      modify-subnet-attribute @ assign-ipv6-address-on-creation! map-public-ip-on-launch! subnet-id= map-customer-owned-ip-on-launch! customer-owned-ipv4-pool= enable-dns64! private-dns-hostname-type-on-launch= enable-resource-name-dns-a-record-on-launch! enable-resource-name-dns-aaaa-record-on-launch! enable-lni-at-device-index= disable-lni-at-device-index!
      modify-traffic-mirror-filter-network-services @ traffic-mirror-filter-id= add-network-services* remove-network-services* dry-run!
      modify-traffic-mirror-filter-rule @ traffic-mirror-filter-rule-id= traffic-direction= rule-number= rule-action= destination-port-range= source-port-range= protocol= destination-cidr-block= source-cidr-block= description= remove-fields* dry-run!
      modify-traffic-mirror-session @ traffic-mirror-session-id= traffic-mirror-target-id= traffic-mirror-filter-id= packet-length= session-number= virtual-network-id= description= remove-fields* dry-run!
      modify-transit-gateway @ transit-gateway-id= description= options= dry-run!
      modify-transit-gateway-attachment-nat-configuration @ transit-gateway-attachment-id= nat-gateway-support= nat-system-route-support= nat-gateway-rules* reset-nat-gateway-rules! dry-run!
      modify-transit-gateway-metering-policy @ transit-gateway-metering-policy-id= add-middlebox-attachment-ids* remove-middlebox-attachment-ids* dry-run!
      modify-transit-gateway-network-function-attachment @ transit-gateway-attachment-id= add-availability-zones* add-availability-zone-ids* remove-availability-zones* remove-availability-zone-ids* dry-run!
      modify-transit-gateway-peering-attachment @ transit-gateway-attachment-id= options= dry-run!
      modify-transit-gateway-policy-table-entry @ transit-gateway-policy-table-id= policy-rule-number= policy-rule= target-route-table-id= dry-run!
      modify-transit-gateway-prefix-list-reference @ transit-gateway-route-table-id= prefix-list-id= transit-gateway-attachment-id= blackhole! dry-run!
      modify-transit-gateway-vpc-attachment @ transit-gateway-attachment-id= add-subnet-ids* remove-subnet-ids* options= dry-run!
      modify-verified-access-endpoint @ verified-access-endpoint-id= verified-access-group-id= load-balancer-options= network-interface-options= description= client-token= dry-run! rds-options= cidr-options=
      modify-verified-access-endpoint-policy @ verified-access-endpoint-id= policy-enabled! policy-document= client-token= dry-run! sse-specification=
      modify-verified-access-group @ verified-access-group-id= verified-access-instance-id= description= client-token= dry-run!
      modify-verified-access-group-policy @ verified-access-group-id= policy-enabled! policy-document= client-token= dry-run! sse-specification=
      modify-verified-access-instance @ verified-access-instance-id= description= dry-run! client-token= cidr-endpoints-custom-sub-domain=
      modify-verified-access-instance-logging-configuration @ verified-access-instance-id= access-logs= dry-run! client-token=
      modify-verified-access-trust-provider @ verified-access-trust-provider-id= oidc-options= device-options= description= dry-run! client-token= sse-specification= native-application-oidc-options=
      modify-volume @ dry-run! volume-id= size= volume-type= iops= throughput= multi-attach-enabled! multi-availability-zone-configuration= trim-on-attach=
      modify-volume-attribute @ auto-enable-io! volume-id= dry-run!
      modify-vpc-attribute @ enable-dns-hostnames! enable-dns-support! vpc-id= enable-network-address-usage-metrics!
      modify-vpc-block-public-access-exclusion @ dry-run! exclusion-id= internet-gateway-exclusion-mode=
      modify-vpc-block-public-access-options @ dry-run! internet-gateway-block-mode=
      modify-vpc-encryption-control @ dry-run! vpc-encryption-control-id= mode= internet-gateway-exclusion= egress-only-internet-gateway-exclusion= nat-gateway-exclusion= virtual-private-gateway-exclusion= vpc-peering-exclusion= lambda-exclusion= vpc-lattice-exclusion= elastic-file-system-exclusion= global-accelerator-exclusion= api-gateway-v2-exclusion=
      modify-vpc-endpoint @ dry-run! vpc-endpoint-id= reset-policy! policy-document= add-route-table-ids* remove-route-table-ids* add-subnet-ids* remove-subnet-ids* add-security-group-ids* remove-security-group-ids* ip-address-type= dns-options= private-dns-enabled! subnet-configurations*
      modify-vpc-endpoint-connection-notification @ dry-run! connection-notification-id= connection-notification-arn= connection-events*
      modify-vpc-endpoint-payer-responsibility @ dry-run! service-id= vpc-endpoint-id= payer-responsibility= scope=
      modify-vpc-endpoint-service-configuration @ dry-run! service-id= private-dns-name= remove-private-dns-name! acceptance-required! add-network-load-balancer-arns* remove-network-load-balancer-arns* add-gateway-load-balancer-arns* remove-gateway-load-balancer-arns* add-supported-ip-address-types* remove-supported-ip-address-types* add-supported-regions* remove-supported-regions*
      modify-vpc-endpoint-service-payer-responsibility @ dry-run! service-id= payer-responsibility=
      modify-vpc-endpoint-service-permissions @ dry-run! service-id= add-allowed-principals* remove-allowed-principals* permission-type=
      modify-vpc-peering-connection-options @ accepter-peering-connection-options= dry-run! requester-peering-connection-options= vpc-peering-connection-id=
      modify-vpc-tenancy @ vpc-id= instance-tenancy= dry-run!
      modify-vpn-connection @ vpn-connection-id= transit-gateway-id= customer-gateway-id= vpn-gateway-id= dry-run!
      modify-vpn-connection-options @ vpn-connection-id= local-ipv4-network-cidr= remote-ipv4-network-cidr= local-ipv6-network-cidr= remote-ipv6-network-cidr= tunnel-bandwidth= dry-run!
      modify-vpn-tunnel-certificate @ vpn-connection-id= vpn-tunnel-outside-ip-address= dry-run!
      modify-vpn-tunnel-options @ vpn-connection-id= vpn-tunnel-outside-ip-address= tunnel-options= dry-run! skip-tunnel-replacement! pre-shared-key-storage=
      monitor-instances @ instance-ids* metric-category-ids* dry-run!
      move-address-to-vpc @ dry-run! public-ip=
      move-byoip-cidr-to-ipam @ dry-run! cidr= ipam-pool-id= ipam-pool-owner=
      move-capacity-reservation-instances @ dry-run! client-token= source-capacity-reservation-id= destination-capacity-reservation-id= instance-count=
      provision-byoip-cidr @ cidr= cidr-authorization-context= publicly-advertisable! description= dry-run! pool-tag-specifications* multi-region! network-border-group=
      provision-ipam-byoasn @ dry-run! ipam-id= asn= asn-authorization-context=
      provision-ipam-pool-cidr @ dry-run! ipam-pool-id= cidr= cidr-authorization-context= netmask-length= client-token= verification-method= ipam-external-resource-verification-token-id=
      provision-public-ipv4-pool-cidr @ dry-run! ipam-pool-id= pool-id= netmask-length= network-border-group=
      purchase-capacity-block @ dry-run! tag-specifications* capacity-block-offering-id= instance-platform=
      purchase-capacity-block-extension @ capacity-block-extension-offering-id= capacity-reservation-id= dry-run!
      purchase-host-reservation @ client-token= currency-code= host-id-set* limit-price= offering-id= tag-specifications*
      purchase-reserved-instances-offering @ instance-count= reserved-instances-offering-id= purchase-time= dry-run! limit-price=
      purchase-scheduled-instances @ client-token= dry-run! purchase-requests*
      reboot-instances @ instance-ids* dry-run!
      register-image @ image-location= billing-products* boot-mode= tpm-support= uefi-data= imds-support= tag-specifications* dry-run! name= description= architecture= kernel-id= ramdisk-id= root-device-name= block-device-mappings* virtualization-type= sriov-net-support= ena-support!
      register-instance-event-notification-attributes @ dry-run! instance-tag-attribute=
      register-transit-gateway-multicast-group-members @ transit-gateway-multicast-domain-id= group-ip-address= network-interface-ids* dry-run!
      register-transit-gateway-multicast-group-sources @ transit-gateway-multicast-domain-id= group-ip-address= network-interface-ids* dry-run!
      reject-capacity-reservation-billing-ownership @ dry-run! capacity-reservation-id=
      reject-transit-gateway-client-vpn-attachment @ transit-gateway-attachment-id= dry-run!
      reject-transit-gateway-multicast-domain-associations @ transit-gateway-multicast-domain-id= transit-gateway-attachment-id= subnet-ids* dry-run!
      reject-transit-gateway-peering-attachment @ transit-gateway-attachment-id= dry-run!
      reject-transit-gateway-sse-connect-attachment @ transit-gateway-attachment-id= dry-run!
      reject-transit-gateway-vpc-attachment @ transit-gateway-attachment-id= dry-run!
      reject-vpc-endpoint-connections @ dry-run! service-id= vpc-endpoint-ids* transit-gateway-attachment-ids*
      reject-vpc-peering-connection @ dry-run! vpc-peering-connection-id=
      release-address @ allocation-id= public-ip= network-border-group= dry-run!
      release-hosts @ host-ids*
      release-ipam-pool-allocation @ dry-run! ipam-pool-id= cidr= ipam-pool-allocation-id=
      replace-iam-instance-profile-association @ iam-instance-profile= association-id=
      replace-image-criteria-in-allowed-images-settings @ image-criteria* dry-run!
      replace-image-instance-type-specification @ image-id= instance-type-specification= dry-run!
      replace-network-acl-association @ dry-run! association-id= network-acl-id=
      replace-network-acl-entry @ dry-run! network-acl-id= rule-number= protocol= rule-action= egress ingress cidr-block= ipv6-cidr-block= icmp-type-code= port-range=
      replace-route @ destination-prefix-list-id= vpc-endpoint-id= local-target! transit-gateway-id= local-gateway-id= carrier-gateway-id= core-network-arn= odb-network-arn= dry-run! route-table-id= destination-cidr-block= gateway-id= destination-ipv6-cidr-block= egress-only-internet-gateway-id= instance-id= network-interface-id= vpc-peering-connection-id= nat-gateway-id=
      replace-route-table-association @ dry-run! association-id= route-table-id=
      replace-transit-gateway-route @ destination-cidr-block= transit-gateway-route-table-id= transit-gateway-attachment-id= blackhole! dry-run!
      replace-vpn-tunnel @ vpn-connection-id= vpn-tunnel-outside-ip-address= apply-pending-maintenance! dry-run!
      report-instance-status @ dry-run! instances* status= start-time= end-time= reason-codes* description=
      request-spot-fleet @ dry-run! spot-fleet-request-config=
      request-spot-instances @ launch-specification= tag-specifications* instance-interruption-behavior= dry-run! spot-price= client-token= instance-count= type= valid-from= valid-until= launch-group= availability-zone-group= block-duration-minutes=
      reset-address-attribute @ allocation-id= attribute= dry-run!
      reset-ebs-default-kms-key-id @ dry-run!
      reset-fpga-image-attribute @ dry-run! fpga-image-id= attribute=
      reset-image-attribute @ attribute= image-id= dry-run!
      reset-instance-attribute @ dry-run! instance-id= attribute=
      reset-network-interface-attribute @ dry-run! network-interface-id= source-dest-check=
      reset-security-group-attribute @ group-id= attribute= dry-run!
      reset-snapshot-attribute @ attribute= snapshot-id= dry-run!
      restore-address-to-classic @ dry-run! public-ip=
      restore-image-from-recycle-bin @ image-id= dry-run!
      restore-managed-prefix-list-version @ dry-run! prefix-list-id= previous-version= current-version=
      restore-snapshot-from-recycle-bin @ snapshot-id= dry-run!
      restore-snapshot-tier @ snapshot-id= temporary-restore-days= permanent-restore! dry-run!
      restore-volume-from-recycle-bin @ volume-id= dry-run!
      revoke-client-vpn-ingress @ client-vpn-endpoint-id= target-network-cidr= access-group-id= revoke-all-groups! dry-run!
      revoke-security-group-egress @ security-group-rule-ids* dry-run! group-id= ip-permissions* protocol= port= cidr= source-group= group-owner=
      revoke-security-group-ingress @ group-id= group-name= ip-permissions* security-group-rule-ids* dry-run! protocol= port= cidr= source-group= group-owner=
      run-instances @ block-device-mappings* image-id= instance-type= ipv6-address-count= ipv6-addresses* kernel-id= key-name= monitoring= placement= ramdisk-id= security-group-ids* security-groups* subnet-id= user-data= elastic-gpu-specification* elastic-inference-accelerators* tag-specifications* launch-template= instance-market-options= credit-specification= cpu-options= capacity-reservation-specification= hibernation-options= license-specifications* metadata-options= enclave-options= private-dns-name-options= maintenance-options= disable-api-stop! enable-primary-ipv6! network-performance-options= operator= secondary-interfaces* dry-run! disable-api-termination enable-api-termination instance-initiated-shutdown-behavior= private-ip-address= client-token= additional-info= network-interfaces* iam-instance-profile= ebs-optimized! count= secondary-private-ip-addresses= secondary-private-ip-address-count= associate-public-ip-address!
      run-scheduled-instances @ client-token= dry-run! instance-count= launch-specification= scheduled-instance-id=
      search-local-gateway-routes @ local-gateway-route-table-id= filters* dry-run! starting-token= page-size= max-items=
      search-transit-gateway-multicast-groups @ transit-gateway-multicast-domain-id= filters* dry-run! starting-token= page-size= max-items=
      search-transit-gateway-routes @ transit-gateway-route-table-id= filters* dry-run! starting-token= page-size= max-items=
      send-diagnostic-interrupt @ instance-id= dry-run!
      start-declarative-policies-report @ dry-run! s3-bucket= s3-prefix= target-id= tag-specifications*
      start-instances @ instance-ids* additional-info= dry-run!
      start-network-insights-access-scope-analysis @ network-insights-access-scope-id= dry-run! tag-specifications* client-token=
      start-network-insights-analysis @ network-insights-path-id= additional-accounts* filter-in-arns* filter-out-arns* dry-run! tag-specifications* client-token=
      start-vpc-endpoint-service-private-dns-verification @ dry-run! service-id=
      stop-instances @ instance-ids* hibernate! skip-os-shutdown! dry-run! force!
      terminate-client-vpn-connections @ client-vpn-endpoint-id= connection-id= username= dry-run!
      terminate-instances @ instance-ids* force! skip-os-shutdown! dry-run!
      unassign-ipv6-addresses @ ipv6-prefixes* network-interface-id= ipv6-addresses*
      unassign-private-ip-addresses @ ipv4-prefixes* network-interface-id= private-ip-addresses*
      unassign-private-nat-gateway-address @ nat-gateway-id= private-ip-addresses* max-drain-duration-seconds= dry-run!
      unlock-snapshot @ snapshot-id= dry-run!
      unmonitor-instances @ instance-ids* metric-category-ids* dry-run!
      update-capacity-manager-monitored-tag-keys @ activate-tag-keys* deactivate-tag-keys* dry-run! client-token=
      update-capacity-manager-organizations-access @ organizations-access! dry-run! client-token=
      update-interruptible-capacity-reservation-allocation @ capacity-reservation-id= target-instance-count= dry-run! zero-size-preference=
      update-security-group-rule-descriptions-egress @ dry-run! group-id= group-name= ip-permissions* security-group-rule-descriptions*
      update-security-group-rule-descriptions-ingress @ dry-run! group-id= group-name= ip-permissions* security-group-rule-descriptions*
      validate-security-group-quotas-for-interface @ security-group-ids* dry-run!
      withdraw-byoip-cidr @ cidr= dry-run!
    ecs
      associate-gateway-with-cluster @ gateway= cluster=
      continue-service-deployment @ service-deployment-arn= hook-id= action=
      create-capacity-provider @ name= cluster= auto-scaling-group-provider= managed-instances-provider= tags*
      create-cluster @ cluster-name= tags* settings* configuration= capacity-providers* default-capacity-provider-strategy* service-connect-defaults=
      create-daemon @ daemon-name= cluster-arn= daemon-task-definition-arn= capacity-provider-arns* deployment-configuration= tags* propagate-tags= enable-ecs-managed-tags! enable-execute-command disable-execute-command client-token= critical!
      create-express-gateway-service @ execution-role-arn= infrastructure-role-arn= service-name= cluster= health-check-path= primary-container= task-role-arn= network-configuration= cpu= memory= cpu-architecture= scaling-target= tags* task-definition-arn= monitor-resources= monitor-mode=
      create-gateway @ name= infrastructure-role-arn= client-token= deletion-protection! configuration= tags* propagate-tags=
      create-service @ cluster= service-name= task-definition= availability-zone-rebalancing= load-balancers* service-registries* desired-count= client-token= launch-type= capacity-provider-strategy* platform-version= role= deployment-configuration= placement-constraints* placement-strategy* network-configuration= health-check-grace-period-seconds= scheduling-strategy= deployment-controller= tags* enable-ecs-managed-tags! propagate-tags= enable-execute-command disable-execute-command service-connect-configuration= volume-configurations* vpc-lattice-configurations* gateway-connectors* monitoring=
      create-task-set @ service= cluster= external-id= task-definition= network-configuration= load-balancers* service-registries* launch-type= capacity-provider-strategy* platform-version= scale= client-token= tags*
      delete-account-setting @ name= principal-arn=
      delete-attributes @ cluster= attributes*
      delete-capacity-provider @ capacity-provider= cluster=
      delete-cluster @ cluster=
      delete-daemon @ daemon-arn=
      delete-daemon-task-definition @ daemon-task-definition=
      delete-express-gateway-service @ service-arn= monitor-resources= monitor-mode=
      delete-gateway @ gateway=
      delete-service @ cluster= service= force!
      delete-task-definitions @ task-definitions*
      delete-task-set @ cluster= service= task-set= force!
      deploy service= task-definition= codedeploy-appspec= cluster= codedeploy-application= codedeploy-deployment-group=
      deregister-container-instance @ cluster= container-instance= force!
      deregister-task-definition @ task-definition=
      describe-capacity-providers @ capacity-providers* cluster= include* max-results= next-token=
      describe-clusters @ clusters* include*
      describe-container-instances @ cluster= container-instances* include*
      describe-daemon @ daemon-arn=
      describe-daemon-deployments @ daemon-deployment-arns*
      describe-daemon-revisions @ daemon-revision-arns*
      describe-daemon-task-definition @ daemon-task-definition=
      describe-express-gateway-service @ service-arn= include*
      describe-gateway @ gateway=
      describe-gateway-resources @ gateway= max-results= next-token=
      describe-gateway-route @ gateway-route-arn=
      describe-service-deployments @ service-deployment-arns*
      describe-service-revisions @ service-revision-arns*
      describe-services @ cluster= services* include*
      describe-task-definition @ task-definition= include*
      describe-task-sets @ cluster= service= task-sets* include*
      describe-tasks @ cluster= tasks* include*
      disassociate-gateway-from-cluster @ gateway= cluster=
      discover-poll-endpoint @ container-instance= cluster=
      execute-command @ cluster= container= command= interactive non-interactive task=
      get-task-protection @ cluster= tasks*
      list-account-settings @ name= value= principal-arn= effective-settings! starting-token= page-size= max-items=
      list-attributes @ cluster= target-type= attribute-name= attribute-value= starting-token= page-size= max-items=
      list-clusters @ starting-token= page-size= max-items=
      list-container-instances @ cluster= filter= status= starting-token= page-size= max-items=
      list-daemon-deployments @ daemon-arn= status* created-at= max-results= next-token=
      list-daemon-task-definitions @ family-prefix= family= revision= status= sort= next-token= max-results=
      list-daemons @ cluster-arn= capacity-provider-arns* max-results= next-token=
      list-gateway-cluster-associations @ gateway= cluster= status* starting-token= page-size= max-items=
      list-gateway-routes @ gateway= cluster= service= service-container-port-name= status* starting-token= page-size= max-items=
      list-gateways @ names* status* starting-token= page-size= max-items=
      list-service-deployments @ service= cluster= status* created-at= next-token= max-results=
      list-services @ cluster= launch-type= scheduling-strategy= resource-management-type= starting-token= page-size= max-items=
      list-services-by-namespace @ namespace= starting-token= page-size= max-items=
      list-tags-for-resource @ resource-arn=
      list-task-definition-families @ family-prefix= status= starting-token= page-size= max-items=
      list-task-definitions @ family-prefix= status= sort= starting-token= page-size= max-items=
      list-tasks @ cluster= container-instance= family= started-by= service-name= desired-status= launch-type= daemon-name= starting-token= page-size= max-items=
      monitor-express-gateway-service service-arn= resource-view= mode= timeout=
      put-account-setting @ name= value= principal-arn=
      put-account-setting-default @ name= value=
      put-attributes @ cluster= attributes*
      put-cluster-capacity-providers @ cluster= capacity-providers* default-capacity-provider-strategy*
      register-container-instance @ cluster= instance-identity-document= instance-identity-document-signature= total-resources* version-info= container-instance-arn= attributes* platform-devices* tags*
      register-daemon-task-definition @ family= task-role-arn= execution-role-arn= container-definitions* cpu= memory= volumes* tags* pid-mode= ipc-mode=
      register-task-definition @ family= task-role-arn= execution-role-arn= network-mode= container-definitions* volumes* placement-constraints* requires-compatibilities* cpu= memory= tags* pid-mode= ipc-mode= proxy-configuration= inference-accelerators* ephemeral-storage= runtime-platform= enable-fault-injection! trusted-execution-configuration=
      run-task @ capacity-provider-strategy* cluster= count= enable-ecs-managed-tags! enable-execute-command disable-execute-command group= launch-type= network-configuration= overrides= placement-constraints* placement-strategy* platform-version= propagate-tags= reference-id= started-by= tags* task-definition= client-token= volume-configurations*
      start-task @ cluster= container-instances* enable-ecs-managed-tags! enable-execute-command disable-execute-command group= network-configuration= overrides= propagate-tags= reference-id= started-by= tags* task-definition= volume-configurations*
      stop-service-deployment @ service-deployment-arn= stop-type=
      stop-task @ cluster= task= reason=
      submit-attachment-state-changes @ cluster= attachments*
      submit-container-state-change @ cluster= task= container-name= runtime-id= status= exit-code= reason= network-bindings*
      submit-task-state-change @ cluster= task= status= reason= containers* attachments* managed-agents* pull-started-at= pull-stopped-at= execution-stopped-at=
      tag-resource @ resource-arn= tags*
      untag-resource @ resource-arn= tag-keys*
      update-capacity-provider @ name= cluster= auto-scaling-group-provider= managed-instances-provider=
      update-cluster @ cluster= settings* configuration= service-connect-defaults=
      update-cluster-settings @ cluster= settings*
      update-container-agent @ cluster= container-instance=
      update-container-instances-state @ cluster= container-instances* status=
      update-daemon @ daemon-arn= daemon-task-definition-arn= capacity-provider-arns* deployment-configuration= propagate-tags= enable-ecs-managed-tags! enable-execute-command disable-execute-command critical!
      update-express-gateway-service @ service-arn= execution-role-arn= health-check-path= primary-container= task-role-arn= network-configuration= cpu= memory= cpu-architecture= scaling-target= task-definition-arn= monitor-resources= monitor-mode=
      update-gateway @ gateway= infrastructure-role-arn= deletion-protection! configuration= propagate-tags=
      update-service @ cluster= service= desired-count= task-definition= capacity-provider-strategy* deployment-configuration= availability-zone-rebalancing= network-configuration= placement-constraints* placement-strategy* platform-version= force-new-deployment! health-check-grace-period-seconds= deployment-controller= enable-execute-command disable-execute-command enable-ecs-managed-tags! load-balancers* propagate-tags= service-registries* service-connect-configuration= volume-configurations* vpc-lattice-configurations* gateway-connectors* monitoring=
      update-service-primary-task-set @ cluster= service= primary-task-set=
      update-task-protection @ cluster= tasks* protection-enabled! expires-in-minutes=
      update-task-set @ cluster= service= task-set= scale=
    eks
      activate-certificate-authority @ cluster-name= certificate-authority-id= client-request-token=
      associate-access-policy @ cluster-name= principal-arn= policy-arn= access-scope=
      associate-encryption-config @ cluster-name= encryption-config* client-request-token=
      associate-identity-provider-config @ cluster-name= oidc= tags= client-request-token=
      cancel-update @ name= update-id= client-request-token=
      create-access-entry @ cluster-name= principal-arn= kubernetes-groups* tags= client-request-token= username= type=
      create-addon @ cluster-name= addon-name= addon-version= service-account-role-arn= resolve-conflicts= client-request-token= tags= configuration-values= pod-identity-associations* namespace-config=
      create-capability @ capability-name= cluster-name= client-request-token= type= role-arn= configuration= tags= delete-propagation-policy=
      create-certificate-authority @ cluster-name= client-request-token=
      create-cluster @ name= role-arn= resources-vpc-config= kubernetes-network-config= logging= client-request-token= tags= encryption-config* outpost-config= access-config= bootstrap-self-managed-addons! upgrade-policy= zonal-shift-config= remote-network-config= compute-config= storage-config= deletion-protection! control-plane-scaling-config= kube-api-server-config= kube-scheduler-config= kube-controller-manager-config= kubernetes-version=
      create-eks-anywhere-subscription @ name= term= license-quantity= license-type= auto-renew! client-request-token= tags=
      create-fargate-profile @ fargate-profile-name= cluster-name= pod-execution-role-arn= subnets* selectors* client-request-token= tags=
      create-nodegroup @ cluster-name= nodegroup-name= scaling-config= disk-size= subnets* instance-types* ami-type= remote-access= node-role= labels= taints* tags= client-request-token= launch-template= update-config= node-repair-config= capacity-type= release-version= warm-pool-config= kubernetes-version=
      create-pod-identity-association @ cluster-name= namespace= service-account= role-arn= client-request-token= tags= disable-session-tags! target-role-arn= policy= workload-identity-config=
      delete-access-entry @ cluster-name= principal-arn=
      delete-addon @ cluster-name= addon-name= preserve!
      delete-capability @ cluster-name= capability-name=
      delete-certificate-authority @ cluster-name= certificate-authority-id= client-request-token=
      delete-cluster @ name=
      delete-eks-anywhere-subscription @ id=
      delete-fargate-profile @ cluster-name= fargate-profile-name=
      delete-nodegroup @ cluster-name= nodegroup-name=
      delete-pod-identity-association @ cluster-name= association-id=
      deregister-cluster @ name=
      describe-access-entry @ cluster-name= principal-arn=
      describe-addon @ cluster-name= addon-name=
      describe-addon-configuration @ addon-name= addon-version=
      describe-addon-versions @ kubernetes-version= addon-name= types* publishers* owners* starting-token= page-size= max-items=
      describe-capability @ cluster-name= capability-name=
      describe-certificate-authority @ cluster-name= certificate-authority-id=
      describe-cluster @ name=
      describe-cluster-versions @ cluster-type= default-only! include-all! cluster-versions* status= version-status= starting-token= page-size= max-items=
      describe-eks-anywhere-subscription @ id=
      describe-fargate-profile @ cluster-name= fargate-profile-name=
      describe-identity-provider-config @ cluster-name= identity-provider-config=
      describe-insight @ cluster-name= id=
      describe-insights-refresh @ cluster-name=
      describe-nodegroup @ cluster-name= nodegroup-name=
      describe-pod-identity-association @ cluster-name= association-id=
      describe-update @ name= update-id= nodegroup-name= addon-name= capability-name=
      disassociate-access-policy @ cluster-name= principal-arn= policy-arn=
      disassociate-identity-provider-config @ cluster-name= identity-provider-config= client-request-token=
      get-token cluster-name= role-arn= cluster-id=
      list-access-entries @ cluster-name= associated-policy-arn= starting-token= page-size= max-items=
      list-access-policies @ starting-token= page-size= max-items=
      list-addons @ cluster-name= starting-token= page-size= max-items=
      list-associated-access-policies @ cluster-name= principal-arn= starting-token= page-size= max-items=
      list-capabilities @ cluster-name= starting-token= page-size= max-items=
      list-certificate-authorities @ cluster-name= starting-token= page-size= max-items=
      list-clusters @ include* starting-token= page-size= max-items=
      list-eks-anywhere-subscriptions @ include-status* starting-token= page-size= max-items=
      list-fargate-profiles @ cluster-name= starting-token= page-size= max-items=
      list-identity-provider-configs @ cluster-name= starting-token= page-size= max-items=
      list-insights @ cluster-name= filter= starting-token= page-size= max-items=
      list-nodegroups @ cluster-name= starting-token= page-size= max-items=
      list-pod-identity-associations @ cluster-name= namespace= service-account= starting-token= page-size= max-items=
      list-tags-for-resource @ resource-arn=
      list-updates @ name= nodegroup-name= addon-name= capability-name= starting-token= page-size= max-items=
      register-cluster @ name= connector-config= client-request-token= tags=
      start-insights-refresh @ cluster-name=
      tag-resource @ resource-arn= tags=
      untag-resource @ resource-arn= tag-keys*
      update-access-entry @ cluster-name= principal-arn= kubernetes-groups* client-request-token= username=
      update-addon @ cluster-name= addon-name= addon-version= service-account-role-arn= resolve-conflicts= client-request-token= configuration-values= pod-identity-associations*
      update-capability @ cluster-name= capability-name= role-arn= configuration= client-request-token= delete-propagation-policy=
      update-cluster-config @ name= resources-vpc-config= logging= client-request-token= access-config= upgrade-policy= zonal-shift-config= compute-config= kubernetes-network-config= storage-config= remote-network-config= deletion-protection! control-plane-scaling-config= kube-api-server-config= kube-scheduler-config= kube-controller-manager-config=
      update-cluster-version @ name= client-request-token= force! rollback-config= kubernetes-version=
      update-eks-anywhere-subscription @ id= auto-renew! client-request-token=
      update-kubeconfig name= kubeconfig= role-arn= proxy-url= dry-run verbose alias= user-alias= assume-role-arn=
      update-nodegroup-config @ cluster-name= nodegroup-name= labels= taints= scaling-config= update-config= node-repair-config= warm-pool-config= client-request-token=
      update-nodegroup-version @ cluster-name= nodegroup-name= release-version= launch-template= force! client-request-token= kubernetes-version=
      update-pod-identity-association @ cluster-name= association-id= role-arn= client-request-token= disable-session-tags! target-role-arn= policy= workload-identity-config=
    ecr
      batch-check-layer-availability @ registry-id= repository-name= layer-digests*
      batch-delete-image @ registry-id= repository-name= image-ids*
      batch-get-image @ registry-id= repository-name= image-ids* accepted-media-types*
      batch-get-repository-scanning-configuration @ repository-names*
      complete-layer-upload @ registry-id= repository-name= upload-id= layer-digests*
      create-pull-through-cache-rule @ ecr-repository-prefix= upstream-registry-url= registry-id= upstream-registry= credential-arn= custom-role-arn= upstream-role-arn= upstream-repository-prefix=
      create-repository @ registry-id= repository-name= tags* image-tag-mutability= image-tag-mutability-exclusion-filters* image-scanning-configuration= encryption-configuration=
      create-repository-creation-template @ prefix= description= encryption-configuration= resource-tags* image-tag-mutability= image-tag-mutability-exclusion-filters* repository-policy= lifecycle-policy= applied-for* custom-role-arn=
      delete-lifecycle-policy @ registry-id= repository-name=
      delete-pull-through-cache-rule @ ecr-repository-prefix= registry-id=
      delete-registry-policy @
      delete-repository @ registry-id= repository-name= force!
      delete-repository-creation-template @ prefix=
      delete-repository-policy @ registry-id= repository-name=
      delete-signing-configuration @
      deregister-pull-time-update-exclusion @ principal-arn=
      describe-image-replication-status @ repository-name= image-id= registry-id=
      describe-image-scan-findings @ registry-id= repository-name= image-id= starting-token= page-size= max-items=
      describe-image-signing-status @ repository-name= image-id= registry-id=
      describe-images @ registry-id= repository-name= image-ids* filter= starting-token= page-size= max-items=
      describe-pull-through-cache-rules @ registry-id= ecr-repository-prefixes* starting-token= page-size= max-items=
      describe-registry @
      describe-replication-backfill-results @ registry-id= replication-backfill-id= result-status-filter= starting-token= page-size= max-items=
      describe-repositories @ registry-id= repository-names* starting-token= page-size= max-items=
      describe-repository-creation-templates @ prefixes* starting-token= page-size= max-items=
      get-account-setting @ name=
      get-authorization-token @ registry-ids*
      get-download-url-for-layer @ registry-id= repository-name= layer-digest=
      get-lifecycle-policy @ registry-id= repository-name=
      get-lifecycle-policy-preview @ registry-id= repository-name= image-ids* filter= starting-token= page-size= max-items=
      get-login-password
      get-registry-policy @
      get-registry-scanning-configuration @
      get-repository-policy @ registry-id= repository-name=
      get-signing-configuration @
      initiate-layer-upload @ registry-id= repository-name=
      list-image-referrers @ registry-id= repository-name= subject-id= filter= next-token= max-results=
      list-images @ registry-id= repository-name= filter= starting-token= page-size= max-items=
      list-pull-time-update-exclusions @ max-results= next-token=
      list-replication-backfills @ registry-id= starting-token= page-size= max-items=
      list-tags-for-resource @ resource-arn=
      put-account-setting @ name= value=
      put-image @ registry-id= repository-name= image-manifest= image-manifest-media-type= image-tag= image-digest=
      put-image-scanning-configuration @ registry-id= repository-name= image-scanning-configuration=
      put-image-tag-mutability @ registry-id= repository-name= image-tag-mutability= image-tag-mutability-exclusion-filters*
      put-lifecycle-policy @ registry-id= repository-name= lifecycle-policy-text=
      put-registry-policy @ policy-text=
      put-registry-scanning-configuration @ scan-type= rules*
      put-replication-configuration @ replication-configuration=
      put-signing-configuration @ signing-configuration=
      register-pull-time-update-exclusion @ principal-arn=
      set-repository-policy @ registry-id= repository-name= policy-text= force!
      start-image-scan @ registry-id= repository-name= image-id=
      start-lifecycle-policy-preview @ registry-id= repository-name= lifecycle-policy-text=
      start-replication-backfill @ registry-id= destination=
      stop-replication-backfill @ registry-id= replication-backfill-id=
      tag-resource @ resource-arn= tags*
      untag-resource @ resource-arn= tag-keys*
      update-image-storage-class @ registry-id= repository-name= image-id= target-storage-class=
      update-pull-through-cache-rule @ registry-id= ecr-repository-prefix= credential-arn= custom-role-arn= upstream-role-arn=
      update-repository-creation-template @ prefix= description= encryption-configuration= resource-tags* image-tag-mutability= image-tag-mutability-exclusion-filters* repository-policy= lifecycle-policy= applied-for* custom-role-arn=
      upload-layer-part @ registry-id= repository-name= upload-id= part-first-byte= part-last-byte= layer-part-blob=
      validate-pull-through-cache-rule @ ecr-repository-prefix= registry-id=
    ssm
      add-tags-to-resource @ resource-type= resource-id= tags*
      associate-ops-item-related-item @ ops-item-id= association-type= resource-type= resource-uri=
      cancel-command @ command-id= instance-ids*
      cancel-maintenance-window-execution @ window-execution-id=
      create-activation @ description= default-instance-name= iam-role= registration-limit= expiration-date= tags* registration-metadata*
      create-association @ name= document-version= instance-id= parameters= targets* schedule-expression= output-location= association-name= automation-target-parameter-name= max-errors= max-concurrency= compliance-severity= sync-compliance= apply-only-at-cron-interval! calendar-names* target-locations* schedule-offset= duration= target-maps* tags* alarm-configuration= association-dispatch-assume-role=
      create-association-batch @ entries* association-dispatch-assume-role=
      create-cloud-connector @ display-name= role-arn= description= configuration= config-connector-arn= tags*
      create-document @ content= requires* attachments* name= display-name= version-name= document-type= document-format= target-type= tags* cloud-providers*
      create-maintenance-window @ name= description= start-date= end-date= schedule= schedule-timezone= schedule-offset= duration= cutoff= allow-unassociated-targets! client-token= tags*
      create-ops-item @ description= ops-item-type= operational-data= notifications* priority= related-ops-items* source= title= tags* category= severity= actual-start-time= actual-end-time= planned-start-time= planned-end-time= account-id=
      create-ops-metadata @ resource-id= metadata= tags*
      create-patch-baseline @ operating-system= name= global-filters= approval-rules= approved-patches* approved-patches-compliance-level= approved-patches-enable-non-security! rejected-patches* rejected-patches-action= description= sources* available-security-updates-compliance-status= client-token= tags*
      create-resource-data-sync @ sync-name= s3-destination= sync-type= sync-source=
      delete-activation @ activation-id=
      delete-association @ name= instance-id= association-id=
      delete-cloud-connector @ cloud-connector-id=
      delete-document @ name= document-version= version-name= force!
      delete-inventory @ type-name= schema-delete-option= dry-run! client-token=
      delete-maintenance-window @ window-id=
      delete-ops-item @ ops-item-id=
      delete-ops-metadata @ ops-metadata-arn=
      delete-parameter @ name=
      delete-parameters @ names*
      delete-patch-baseline @ baseline-id=
      delete-resource-data-sync @ sync-name= sync-type=
      delete-resource-policy @ resource-arn= policy-id= policy-hash= deletion-mode=
      deregister-default-host-management-configuration @
      deregister-managed-instance @ instance-id=
      deregister-patch-baseline-for-patch-group @ baseline-id= patch-group=
      deregister-target-from-maintenance-window @ window-id= window-target-id= safe!
      deregister-task-from-maintenance-window @ window-id= window-task-id=
      describe-activations @ filters* starting-token= page-size= max-items=
      describe-association @ name= instance-id= association-id= association-version=
      describe-association-execution-targets @ association-id= execution-id= filters* starting-token= page-size= max-items=
      describe-association-executions @ association-id= filters* starting-token= page-size= max-items=
      describe-automation-executions @ filters* starting-token= page-size= max-items=
      describe-automation-step-executions @ automation-execution-id= filters* reverse-order! starting-token= page-size= max-items=
      describe-available-patches @ filters* starting-token= page-size= max-items=
      describe-document @ name= document-version= version-name=
      describe-document-permission @ name= permission-type= max-results= next-token=
      describe-effective-instance-associations @ instance-id= starting-token= page-size= max-items=
      describe-effective-patches-for-patch-baseline @ baseline-id= starting-token= page-size= max-items=
      describe-instance-associations-status @ instance-id= starting-token= page-size= max-items=
      describe-instance-information @ instance-information-filter-list* filters* starting-token= page-size= max-items=
      describe-instance-patch-states @ instance-ids* starting-token= page-size= max-items=
      describe-instance-patch-states-for-patch-group @ patch-group= filters* starting-token= page-size= max-items=
      describe-instance-patches @ instance-id= filters* starting-token= page-size= max-items=
      describe-instance-properties @ instance-property-filter-list* filters-with-operator* starting-token= page-size= max-items=
      describe-inventory-deletions @ deletion-id= starting-token= page-size= max-items=
      describe-maintenance-window-execution-task-invocations @ window-execution-id= task-id= filters* starting-token= page-size= max-items=
      describe-maintenance-window-execution-tasks @ window-execution-id= filters* starting-token= page-size= max-items=
      describe-maintenance-window-executions @ window-id= filters* starting-token= page-size= max-items=
      describe-maintenance-window-schedule @ window-id= targets* resource-type= filters* starting-token= page-size= max-items=
      describe-maintenance-window-targets @ window-id= filters* starting-token= page-size= max-items=
      describe-maintenance-window-tasks @ window-id= filters* starting-token= page-size= max-items=
      describe-maintenance-windows @ filters* starting-token= page-size= max-items=
      describe-maintenance-windows-for-target @ targets* resource-type= starting-token= page-size= max-items=
      describe-ops-items @ ops-item-filters* starting-token= page-size= max-items=
      describe-parameters @ filters* parameter-filters* shared! starting-token= page-size= max-items=
      describe-patch-baselines @ filters* starting-token= page-size= max-items=
      describe-patch-group-state @ patch-group=
      describe-patch-groups @ filters* starting-token= page-size= max-items=
      describe-patch-properties @ operating-system= property= patch-set= starting-token= page-size= max-items=
      describe-sessions @ state= filters* starting-token= page-size= max-items=
      disassociate-ops-item-related-item @ ops-item-id= association-id=
      get-access-token @ access-request-id=
      get-automation-execution @ automation-execution-id=
      get-calendar-state @ calendar-names* at-time=
      get-cloud-connector @ cloud-connector-id=
      get-command-invocation @ command-id= instance-id= plugin-name=
      get-connection-status @ target=
      get-default-patch-baseline @ operating-system=
      get-deployable-patch-snapshot-for-instance @ instance-id= snapshot-id= baseline-override= use-s3-dual-stack-endpoint!
      get-document @ name= version-name= document-version= document-format=
      get-execution-preview @ execution-preview-id=
      get-inventory @ filters* aggregators* result-attributes* starting-token= page-size= max-items=
      get-inventory-schema @ type-name= aggregator! sub-type! starting-token= page-size= max-items=
      get-maintenance-window @ window-id=
      get-maintenance-window-execution @ window-execution-id=
      get-maintenance-window-execution-task @ window-execution-id= task-id=
      get-maintenance-window-execution-task-invocation @ window-execution-id= task-id= invocation-id=
      get-maintenance-window-task @ window-id= window-task-id=
      get-ops-item @ ops-item-id= ops-item-arn=
      get-ops-metadata @ ops-metadata-arn= max-results= next-token=
      get-ops-summary @ sync-name= filters* aggregators* result-attributes* starting-token= page-size= max-items=
      get-parameter @ name= with-decryption!
      get-parameter-history @ name= with-decryption! starting-token= page-size= max-items=
      get-parameters @ names* with-decryption!
      get-parameters-by-path @ path= recursive! parameter-filters* with-decryption! starting-token= page-size= max-items=
      get-patch-baseline @ baseline-id=
      get-patch-baseline-for-patch-group @ patch-group= operating-system=
      get-resource-policies @ resource-arn= starting-token= page-size= max-items=
      get-service-setting @ setting-id=
      label-parameter-version @ name= parameter-version= labels*
      list-association-versions @ association-id= starting-token= page-size= max-items=
      list-associations @ association-filter-list* starting-token= page-size= max-items=
      list-cloud-connectors @ filters* starting-token= page-size= max-items=
      list-command-invocations @ command-id= instance-id= filters* details! starting-token= page-size= max-items=
      list-commands @ command-id= instance-id= filters* starting-token= page-size= max-items=
      list-compliance-items @ filters* resource-ids* resource-types* starting-token= page-size= max-items=
      list-compliance-summaries @ filters* starting-token= page-size= max-items=
      list-document-metadata-history @ name= document-version= metadata= next-token= max-results=
      list-document-versions @ name= starting-token= page-size= max-items=
      list-documents @ document-filter-list* filters* starting-token= page-size= max-items=
      list-inventory-entries @ instance-id= type-name= filters* next-token= max-results=
      list-nodes @ sync-name= filters* starting-token= page-size= max-items=
      list-nodes-summary @ sync-name= filters* aggregators* starting-token= page-size= max-items=
      list-ops-item-events @ filters* starting-token= page-size= max-items=
      list-ops-item-related-items @ ops-item-id= filters* starting-token= page-size= max-items=
      list-ops-metadata @ filters* starting-token= page-size= max-items=
      list-resource-compliance-summaries @ filters* starting-token= page-size= max-items=
      list-resource-data-sync @ sync-type= starting-token= page-size= max-items=
      list-tags-for-resource @ resource-type= resource-id=
      modify-document-permission @ name= permission-type= account-ids-to-add* account-ids-to-remove* shared-document-version=
      put-compliance-items @ resource-id= resource-type= compliance-type= execution-summary= items* item-content-hash= upload-type=
      put-inventory @ instance-id= items*
      put-parameter @ name= description= value= type= key-id= overwrite! allowed-pattern= tags* tier= policies= data-type=
      put-resource-policy @ resource-arn= policy= policy-id= policy-hash=
      register-default-host-management-configuration @ permission-model= role-arn= overwrite!
      register-default-patch-baseline @ baseline-id=
      register-patch-baseline-for-patch-group @ baseline-id= patch-group=
      register-target-with-maintenance-window @ window-id= resource-type= targets* owner-information= name= description= client-token=
      register-task-with-maintenance-window @ window-id= targets* task-arn= service-role-arn= task-type= task-parameters= task-invocation-parameters= priority= max-concurrency= max-errors= logging-info= name= description= client-token= cutoff-behavior= alarm-configuration=
      remove-tags-from-resource @ resource-type= resource-id= tag-keys*
      reset-service-setting @ setting-id=
      resume-session @ session-id=
      send-automation-signal @ automation-execution-id= signal-type= payload=
      send-command @ instance-ids* targets* document-name= document-version= document-hash= document-hash-type= timeout-seconds= comment= parameters= output-s3-region= output-s3-bucket-name= output-s3-key-prefix= max-concurrency= max-errors= service-role-arn= notification-config= cloud-watch-output-config= alarm-configuration=
      start-access-request @ reason= targets* tags*
      start-associations-once @ association-ids*
      start-automation-execution @ document-name= document-version= parameters= client-token= mode= target-parameter-name= targets* target-maps* max-concurrency= max-errors= target-locations* tags* alarm-configuration= target-locations-url=
      start-change-request-execution @ scheduled-time= document-name= document-version= parameters= change-request-name= client-token= auto-approve! runbooks* tags* scheduled-end-time= change-details=
      start-execution-preview @ document-name= document-version= execution-inputs=
      start-session @ target= document-name= reason= parameters=
      stop-automation-execution @ automation-execution-id= type=
      terminate-session @ session-id=
      unlabel-parameter-version @ name= parameter-version= labels*
      update-association @ association-id= parameters= document-version= schedule-expression= output-location= name= targets* association-name= association-version= automation-target-parameter-name= max-errors= max-concurrency= compliance-severity= sync-compliance= apply-only-at-cron-interval! calendar-names* target-locations* schedule-offset= duration= target-maps* alarm-configuration= association-dispatch-assume-role=
      update-association-status @ name= instance-id= association-status=
      update-cloud-connector @ cloud-connector-id= display-name= configuration= description=
      update-document @ content= attachments* name= display-name= version-name= document-version= document-format= target-type= cloud-providers*
      update-document-default-version @ name= document-version=
      update-document-metadata @ name= document-version= document-reviews=
      update-maintenance-window @ window-id= name= description= start-date= end-date= schedule= schedule-timezone= schedule-offset= duration= cutoff= allow-unassociated-targets! enabled! replace!
      update-maintenance-window-target @ window-id= window-target-id= targets* owner-information= name= description= replace!
      update-maintenance-window-task @ window-id= window-task-id= targets* task-arn= service-role-arn= task-parameters= task-invocation-parameters= priority= max-concurrency= max-errors= logging-info= name= description= replace! cutoff-behavior= alarm-configuration=
      update-managed-instance-role @ instance-id= iam-role=
      update-ops-item @ description= operational-data= operational-data-to-delete* notifications* priority= related-ops-items* status= ops-item-id= title= category= severity= actual-start-time= actual-end-time= planned-start-time= planned-end-time= ops-item-arn=
      update-ops-metadata @ ops-metadata-arn= metadata-to-update= keys-to-delete*
      update-patch-baseline @ baseline-id= name= global-filters= approval-rules= approved-patches* approved-patches-compliance-level= approved-patches-enable-non-security! rejected-patches* rejected-patches-action= description= sources* available-security-updates-compliance-status= replace!
      update-resource-data-sync @ sync-name= sync-type= sync-source=
      update-service-setting @ setting-id= setting-value=
      validate-cloud-connector @ cloud-connector-id= starting-token= page-size= max-items=
    logs
      associate-kms-key @ log-group-name= kms-key-id= resource-identifier=
      associate-source-to-s3-table-integration @ integration-arn= data-source=
      cancel-export-task @ task-id=
      cancel-import-task @ import-id=
      create-delivery @ delivery-source-name= delivery-destination-arn= record-fields* field-delimiter= s3-delivery-configuration= tags=
      create-export-task @ task-name= log-group-name= log-stream-name-prefix= from= to= destination= destination-prefix=
      create-import-task @ import-source-arn= import-role-arn= import-filter=
      create-log-anomaly-detector @ log-group-arn-list* detector-name= evaluation-frequency= filter-pattern= kms-key-id= anomaly-visibility-time= tags=
      create-log-group @ log-group-name= kms-key-id= tags= log-group-class= deletion-protection-enabled!
      create-log-stream @ log-group-name= log-stream-name=
      create-lookup-table @ lookup-table-name= description= table-body= query-id= kms-key-id= tags=
      create-scheduled-query @ name= description= query-language= query-string= log-group-identifiers* schedule-expression= timezone= start-time-offset= end-time-offset= destination-configuration= schedule-start-time= schedule-end-time= execution-role-arn= state= tags=
      delete-account-policy @ policy-name= policy-type= dry-run!
      delete-data-protection-policy @ log-group-identifier=
      delete-delivery @ id=
      delete-delivery-destination @ name=
      delete-delivery-destination-policy @ delivery-destination-name=
      delete-delivery-source @ name=
      delete-destination @ destination-name=
      delete-index-policy @ log-group-identifier=
      delete-integration @ integration-name= force!
      delete-log-anomaly-detector @ anomaly-detector-arn=
      delete-log-group @ log-group-name=
      delete-log-stream @ log-group-name= log-stream-name=
      delete-lookup-table @ lookup-table-arn=
      delete-metric-filter @ log-group-name= filter-name=
      delete-query-definition @ query-definition-id=
      delete-resource-policy @ policy-name= resource-arn= expected-revision-id=
      delete-retention-policy @ log-group-name=
      delete-scheduled-query @ identifier=
      delete-subscription-filter @ log-group-name= filter-name=
      delete-syslog-configuration @ log-group-identifier= vpc-endpoint-id=
      delete-transformer @ log-group-identifier=
      describe-account-policies @ policy-type= policy-name= account-identifiers* next-token=
      describe-configuration-templates @ service= log-types* resource-types* delivery-destination-types* starting-token= page-size= max-items=
      describe-deliveries @ delivery-source-names* starting-token= page-size= max-items=
      describe-delivery-destinations @ names* starting-token= page-size= max-items=
      describe-delivery-sources @ resource-arns* starting-token= page-size= max-items=
      describe-destinations @ destination-name-prefix= starting-token= page-size= max-items=
      describe-export-tasks @ task-id= status-code= starting-token= page-size= max-items=
      describe-field-indexes @ log-group-identifiers* index-categories* next-token=
      describe-import-task-batches @ import-id= batch-import-status* limit= next-token=
      describe-import-tasks @ import-id= import-status= import-source-arn= limit= next-token=
      describe-index-policies @ log-group-identifiers* next-token=
      describe-log-groups @ account-identifiers* log-group-name-prefix= log-group-name-pattern= include-linked-accounts! log-group-class= log-group-identifiers* starting-token= page-size= max-items=
      describe-log-streams @ log-group-name= log-group-identifier= log-stream-name-prefix= order-by= descending! starting-token= page-size= max-items=
      describe-lookup-tables @ lookup-table-name-prefix= max-results= next-token=
      describe-metric-filters @ log-group-name= filter-name-prefix= metric-name= metric-namespace= starting-token= page-size= max-items=
      describe-queries @ log-group-name= status= query-language= starting-token= page-size= max-items=
      describe-query-definitions @ query-language= query-definition-name-prefix= max-results= next-token=
      describe-resource-policies @ resource-arn= policy-scope= starting-token= page-size= max-items=
      describe-subscription-filters @ log-group-name= filter-name-prefix= starting-token= page-size= max-items=
      disassociate-kms-key @ log-group-name= resource-identifier=
      disassociate-source-from-s3-table-integration @ identifier=
      filter-log-events @ log-group-name= log-group-identifier= log-stream-names* log-stream-name-prefix= start-time= end-time= filter-pattern= start-from-head! interleaved! unmask! starting-token= page-size= max-items=
      get-data-protection-policy @ log-group-identifier=
      get-delivery @ id=
      get-delivery-destination @ name=
      get-delivery-destination-policy @ delivery-destination-name=
      get-delivery-source @ name=
      get-integration @ integration-name=
      get-log-anomaly-detector @ anomaly-detector-arn=
      get-log-events @ log-group-name= log-group-identifier= log-stream-name= start-time= end-time= next-token= limit= start-from-head! unmask!
      get-log-fields @ data-source-name= data-source-type=
      get-log-group-fields @ log-group-name= time= log-group-identifier=
      get-log-record @ log-record-pointer= unmask!
      get-lookup-table @ lookup-table-arn=
      get-query-results @ query-id= next-token= max-items=
      get-scheduled-query @ identifier=
      get-scheduled-query-history @ identifier= start-time= end-time= execution-statuses* starting-token= page-size= max-items=
      get-storage-tier-policy @
      get-transformer @ log-group-identifier=
      list-aggregate-log-group-summaries @ account-identifiers* include-linked-accounts! log-group-class= log-group-name-pattern= data-sources* group-by= starting-token= page-size= max-items=
      list-anomalies @ anomaly-detector-arn= suppression-state= starting-token= page-size= max-items=
      list-integrations @ integration-name-prefix= integration-type= integration-status=
      list-log-anomaly-detectors @ filter-log-group-arn= starting-token= page-size= max-items=
      list-log-groups @ log-group-name-pattern= log-group-class= include-linked-accounts! account-identifiers* next-token= limit= data-sources* field-index-names* log-group-tags*
      list-log-groups-for-query @ query-id= starting-token= page-size= max-items=
      list-scheduled-queries @ state= schedule-type= starting-token= page-size= max-items=
      list-sources-for-s3-table-integration @ integration-arn= starting-token= page-size= max-items=
      list-syslog-configurations @ log-group-identifier= vpc-endpoint-id= next-token= max-results=
      list-tags-for-resource @ resource-arn=
      list-tags-log-group @ log-group-name=
      put-account-policy @ policy-name= policy-document= policy-type= scope= selection-criteria= dry-run!
      put-bearer-token-authentication @ log-group-identifier= bearer-token-authentication-enabled!
      put-data-protection-policy @ log-group-identifier= policy-document=
      put-delivery-destination @ name= output-format= delivery-destination-configuration= delivery-destination-type= role-arn= tags=
      put-delivery-destination-policy @ delivery-destination-name= delivery-destination-policy=
      put-delivery-source @ name= resource-arn= log-type= tags= delivery-source-configuration=
      put-destination @ destination-name= target-arn= role-arn= tags=
      put-destination-policy @ destination-name= access-policy= force-update!
      put-index-policy @ log-group-identifier= policy-document=
      put-integration @ integration-name= resource-config= integration-type=
      put-log-events @ log-group-name= log-stream-name= log-events* sequence-token= entity=
      put-log-group-deletion-protection @ log-group-identifier= deletion-protection-enabled!
      put-metric-filter @ log-group-name= filter-name= filter-pattern= metric-transformations* apply-on-transformed-logs! field-selection-criteria= emit-system-field-dimensions*
      put-query-definition @ query-language= name= query-definition-id= log-group-names* query-string= client-token= parameters*
      put-resource-policy @ policy-name= policy-document= resource-arn= expected-revision-id=
      put-retention-policy @ log-group-name= retention-in-days=
      put-storage-tier-policy @ storage-tier=
      put-subscription-filter @ log-group-name= filter-name= filter-pattern= destination-arn= role-arn= distribution= apply-on-transformed-logs! field-selection-criteria= emit-system-fields* otlp-destination=
      put-syslog-configuration @ log-group-identifier= vpc-endpoint-id=
      put-transformer @ log-group-identifier= transformer-config*
      start-live-tail log-group-identifiers* log-stream-names* log-stream-name-prefixes* log-event-filter-pattern= mode=
      start-query @ query-language= log-group-name= log-group-names* log-group-identifiers* start-time= end-time= query-string= limit=
      stop-query @ query-id=
      tag-log-group @ log-group-name= tags=
      tag-resource @ resource-arn= tags=
      tail since= follow format= filter-pattern= log-stream-names* log-stream-name-prefix=
      test-metric-filter @ filter-pattern= log-event-messages*
      test-transformer @ transformer-config* log-event-messages*
      untag-log-group @ log-group-name= tags*
      untag-resource @ resource-arn= tag-keys*
      update-anomaly @ anomaly-id= pattern-id= anomaly-detector-arn= suppression-type= suppression-period= baseline!
      update-delivery-configuration @ id= record-fields* field-delimiter= s3-delivery-configuration=
      update-log-anomaly-detector @ anomaly-detector-arn= evaluation-frequency= filter-pattern= anomaly-visibility-time= enabled!
      update-lookup-table @ lookup-table-arn= description= table-body= query-id= kms-key-id=
      update-scheduled-query @ identifier= description= query-language= query-string= log-group-identifiers* schedule-expression= timezone= start-time-offset= end-time-offset= destination-configuration= schedule-start-time= schedule-end-time= execution-role-arn= state=
    cloudwatch
      associate-dataset-kms-key @ dataset-identifier= kms-key-arn=
      create-resource-metrics-configuration @ resource-arn= metric-selections*
      delete-alarm-mute-rule @ alarm-mute-rule-name=
      delete-alarms @ alarm-names*
      delete-anomaly-detector @ anomaly-detector-id= namespace= metric-name= dimensions* stat= single-metric-anomaly-detector= metric-math-anomaly-detector=
      delete-dashboards @ dashboard-names*
      delete-insight-rules @ rule-names*
      delete-metric-data-query-definition @ id=
      delete-metric-stream @ name=
      delete-resource-metrics-configuration @ resource-arn=
      describe-alarm-contributors @ alarm-name= next-token=
      describe-alarm-history @ alarm-name= alarm-contributor-id= alarm-types* history-item-type= start-date= end-date= scan-by= starting-token= page-size= max-items=
      describe-alarms @ alarm-names* alarm-name-prefix= alarm-types* children-of-alarm-name= parents-of-alarm-name= state-value= action-prefix= starting-token= page-size= max-items=
      describe-alarms-for-metric @ metric-name= namespace= statistic= extended-statistic= dimensions* period= unit=
      describe-anomaly-detectors @ anomaly-detector-ids* namespace= metric-name= dimensions* anomaly-detector-types* starting-token= page-size= max-items=
      describe-insight-rules @ next-token= max-results=
      disable-alarm-actions @ alarm-names*
      disable-insight-rules @ rule-names*
      disassociate-dataset-kms-key @ dataset-identifier=
      enable-alarm-actions @ alarm-names*
      enable-insight-rules @ rule-names*
      get-alarm-mute-rule @ alarm-mute-rule-name=
      get-dashboard @ dashboard-name=
      get-dataset @ dataset-identifier=
      get-insight-rule-report @ rule-name= start-time= end-time= period= max-contributor-count= metrics* order-by=
      get-metric-data @ metric-data-queries* start-time= end-time= scan-by= label-options= starting-token= page-size= max-items=
      get-metric-data-query-definition @ id=
      get-metric-statistics @ namespace= metric-name= dimensions* start-time= end-time= period= statistics* extended-statistics* unit=
      get-metric-stream @ name=
      get-metric-widget-image @ metric-widget= output-format=
      get-o-tel-enrichment @
      get-otel-enrichment @
      get-resource-metrics-configuration @ resource-arn=
      list-alarm-mute-rules @ alarm-name= statuses* starting-token= page-size= max-items=
      list-dashboards @ dashboard-name-prefix= starting-token= max-items=
      list-managed-insight-rules @ resource-arn= next-token= max-results=
      list-metric-data-query-definitions @ starting-token= page-size= max-items=
      list-metric-streams @ next-token= max-results=
      list-metrics @ namespace= metric-name= dimensions* recently-active= include-linked-accounts! owning-account= starting-token= max-items=
      list-tags-for-resource @ resource-arn=
      put-alarm-mute-rule @ name= description= rule= mute-targets= tags* start-date= expire-date=
      put-anomaly-detector @ namespace= metric-name= dimensions* stat= configuration= metric-characteristics= single-metric-anomaly-detector= metric-math-anomaly-detector=
      put-composite-alarm @ actions-enabled! alarm-actions* alarm-description= alarm-name= alarm-rule= insufficient-data-actions* ok-actions* tags* actions-suppressor= actions-suppressor-wait-period= actions-suppressor-extension-period= action-configuration=
      put-dashboard @ dashboard-name= dashboard-body= tags*
      put-insight-rule @ rule-name= rule-state= rule-definition= tags* apply-on-transformed-logs!
      put-log-alarm @ alarm-name= alarm-description= scheduled-query-configuration= action-log-line-count= action-log-line-role-arn= actions-enabled! ok-actions* alarm-actions* insufficient-data-actions* query-results-to-evaluate= query-results-to-alarm= threshold= comparison-operator= treat-missing-data= tags* warm-up-configuration= action-configuration=
      put-managed-insight-rules @ managed-rules*
      put-metric-alarm @ alarm-name= alarm-description= actions-enabled! ok-actions* alarm-actions* insufficient-data-actions* metric-name= namespace= statistic= extended-statistic= dimensions* period= unit= evaluation-periods= datapoints-to-alarm= threshold= comparison-operator= treat-missing-data= evaluate-low-sample-count-percentile= metrics* tags* threshold-metric-id= evaluation-window= warm-up-configuration= evaluation-criteria= evaluation-interval= action-configuration=
      put-metric-data @ namespace= metric-data* entity-metric-data* strict-entity-validation! metric-name= timestamp= unit= value= dimensions= statistic-values= storage-resolution=
      put-metric-data-query-definition @ id= path= expression= type= tags*
      put-metric-stream @ name= include-filters* exclude-filters* firehose-arn= role-arn= output-format= tags* statistics-configurations* include-linked-accounts-metrics!
      set-alarm-state @ alarm-name= state-value= state-reason= state-reason-data=
      start-metric-streams @ names*
      start-o-tel-enrichment @ include-filters* exclude-filters* enable-tag-enrichment!
      start-otel-enrichment @ include-filters* exclude-filters* enable-tag-enrichment!
      stop-metric-streams @ names*
      stop-o-tel-enrichment @
      stop-otel-enrichment @
      tag-resource @ resource-arn= tags*
      untag-resource @ resource-arn= tag-keys*
      update-otel-enrichment @ include-filters* exclude-filters* enable-tag-enrichment!
      update-resource-metrics-configuration @ resource-arn= metric-selections*
    cloudfront
      associate-alias @ target-distribution-id= alias=
      associate-distribution-tenant-web-acl @ id= web-acl-arn= if-match=
      associate-distribution-web-acl @ id= web-acl-arn= if-match=
      copy-distribution @ primary-distribution-id= staging! if-match= caller-reference= enabled!
      create-anycast-ip-list @ name= ip-count= tags= ip-address-type= ipam-cidr-configs*
      create-cache-policy @ cache-policy-config=
      create-cloud-front-origin-access-identity @ cloud-front-origin-access-identity-config=
      create-connection-function @ name= connection-function-config= connection-function-code= tags=
      create-connection-group @ name= ipv6-enabled! tags= anycast-ip-list-id= enabled! viewer-fallback=
      create-continuous-deployment-policy @ continuous-deployment-policy-config=
      create-distribution @ distribution-config= origin-domain-name= default-root-object=
      create-distribution-tenant @ distribution-id= name= domains* tags= customizations= parameters* connection-group-id= managed-certificate-request= enabled! on-domain-takeover=
      create-distribution-with-tags @ distribution-config-with-tags=
      create-field-level-encryption-config @ field-level-encryption-config=
      create-field-level-encryption-profile @ field-level-encryption-profile-config=
      create-function @ name= function-config= function-code= tags=
      create-invalidation @ distribution-id= invalidation-batch= paths=
      create-invalidation-for-distribution-tenant @ id= invalidation-batch=
      create-key-group @ key-group-config=
      create-key-value-store @ name= comment= import-source= tags=
      create-monitoring-subscription @ distribution-id= monitoring-subscription=
      create-origin-access-control @ origin-access-control-config=
      create-origin-request-policy @ origin-request-policy-config=
      create-public-key @ public-key-config=
      create-realtime-log-config @ end-points* fields* name= sampling-rate=
      create-response-headers-policy @ response-headers-policy-config=
      create-streaming-distribution @ streaming-distribution-config=
      create-streaming-distribution-with-tags @ streaming-distribution-config-with-tags=
      create-trust-store @ name= ca-certificates-bundle-source= use-client-certificate-ocsp-endpoint! tags=
      create-vpc-origin @ vpc-origin-endpoint-config= tags=
      delete-anycast-ip-list @ id= if-match=
      delete-cache-policy @ id= if-match=
      delete-cloud-front-origin-access-identity @ id= if-match=
      delete-connection-function @ id= if-match=
      delete-connection-group @ id= if-match=
      delete-continuous-deployment-policy @ id= if-match=
      delete-distribution @ id= if-match=
      delete-distribution-tenant @ id= if-match=
      delete-field-level-encryption-config @ id= if-match=
      delete-field-level-encryption-profile @ id= if-match=
      delete-function @ name= if-match=
      delete-key-group @ id= if-match=
      delete-key-value-store @ name= if-match=
      delete-monitoring-subscription @ distribution-id=
      delete-origin-access-control @ id= if-match=
      delete-origin-request-policy @ id= if-match=
      delete-public-key @ id= if-match=
      delete-realtime-log-config @ name= arn=
      delete-resource-policy @ resource-arn=
      delete-response-headers-policy @ id= if-match=
      delete-streaming-distribution @ id= if-match=
      delete-trust-store @ id= if-match=
      delete-vpc-origin @ id= if-match=
      describe-connection-function @ identifier= stage=
      describe-function @ name= stage=
      describe-key-value-store @ name=
      disassociate-distribution-tenant-web-acl @ id= if-match=
      disassociate-distribution-web-acl @ id= if-match=
      get-anycast-ip-list @ id=
      get-cache-policy @ id=
      get-cache-policy-config @ id=
      get-cloud-front-origin-access-identity @ id=
      get-cloud-front-origin-access-identity-config @ id=
      get-connection-function identifier= stage=
      get-connection-group @ identifier=
      get-connection-group-by-routing-endpoint @ routing-endpoint=
      get-continuous-deployment-policy @ id=
      get-continuous-deployment-policy-config @ id=
      get-distribution @ id=
      get-distribution-config @ id=
      get-distribution-tenant @ identifier=
      get-distribution-tenant-by-domain @ domain=
      get-field-level-encryption @ id=
      get-field-level-encryption-config @ id=
      get-field-level-encryption-profile @ id=
      get-field-level-encryption-profile-config @ id=
      get-function name= stage=
      get-invalidation @ distribution-id= id=
      get-invalidation-for-distribution-tenant @ distribution-tenant-id= id=
      get-key-group @ id=
      get-key-group-config @ id=
      get-managed-certificate-details @ identifier=
      get-monitoring-subscription @ distribution-id=
      get-origin-access-control @ id=
      get-origin-access-control-config @ id=
      get-origin-request-policy @ id=
      get-origin-request-policy-config @ id=
      get-public-key @ id=
      get-public-key-config @ id=
      get-realtime-log-config @ name= arn=
      get-resource-policy @ resource-arn=
      get-response-headers-policy @ id=
      get-response-headers-policy-config @ id=
      get-streaming-distribution @ id=
      get-streaming-distribution-config @ id=
      get-trust-store @ identifier=
      get-vpc-origin @ id=
      list-anycast-ip-lists @ marker= max-items=
      list-cache-policies @ type= marker= max-items=
      list-cloud-front-origin-access-identities @ max-items= starting-token= page-size=
      list-conflicting-aliases @ distribution-id= alias= marker= max-items=
      list-connection-functions @ max-items= stage= starting-token= page-size=
      list-connection-groups @ association-filter= max-items= starting-token= page-size=
      list-continuous-deployment-policies @ marker= max-items=
      list-distribution-tenants @ association-filter= max-items= starting-token= page-size=
      list-distribution-tenants-by-customization @ web-acl-arn= certificate-arn= max-items= starting-token= page-size=
      list-distributions @ max-items= starting-token= page-size=
      list-distributions-by-anycast-ip-list-id @ marker= max-items= anycast-ip-list-id=
      list-distributions-by-cache-policy-id @ marker= max-items= cache-policy-id=
      list-distributions-by-connection-function @ max-items= connection-function-identifier= starting-token= page-size=
      list-distributions-by-connection-mode @ max-items= connection-mode= starting-token= page-size=
      list-distributions-by-key-group @ marker= max-items= key-group-id=
      list-distributions-by-origin-request-policy-id @ marker= max-items= origin-request-policy-id=
      list-distributions-by-owned-resource @ resource-arn= marker= max-items=
      list-distributions-by-realtime-log-config @ marker= max-items= realtime-log-config-name= realtime-log-config-arn=
      list-distributions-by-response-headers-policy-id @ marker= max-items= response-headers-policy-id=
      list-distributions-by-trust-store @ trust-store-identifier= max-items= starting-token= page-size=
      list-distributions-by-vpc-origin-id @ marker= max-items= vpc-origin-id=
      list-distributions-by-web-acl-id @ marker= max-items= web-acl-id=
      list-domain-conflicts @ domain= domain-control-validation-resource= max-items= starting-token= page-size=
      list-field-level-encryption-configs @ marker= max-items=
      list-field-level-encryption-profiles @ marker= max-items=
      list-functions @ marker= max-items= stage=
      list-invalidations @ distribution-id= max-items= starting-token= page-size=
      list-invalidations-for-distribution-tenant @ id= max-items= starting-token= page-size=
      list-key-groups @ marker= max-items=
      list-key-value-stores @ max-items= status= starting-token= page-size=
      list-origin-access-controls @ max-items= starting-token= page-size=
      list-origin-request-policies @ type= marker= max-items=
      list-public-keys @ max-items= starting-token= page-size=
      list-realtime-log-configs @ max-items= marker=
      list-response-headers-policies @ type= marker= max-items=
      list-streaming-distributions @ max-items= starting-token= page-size=
      list-tags-for-resource @ resource=
      list-trust-stores @ max-items= starting-token= page-size=
      list-vpc-origins @ marker= max-items=
      publish-connection-function @ id= if-match=
      publish-function @ name= if-match=
      put-resource-policy @ resource-arn= policy-document=
      sign url= policy-resource= key-pair-id= private-key= date-less-than= date-greater-than= ip-address= hash-algorithm=
      sign-cookies resource= key-pair-id= private-key= date-less-than= date-greater-than= ip-address= hash-algorithm=
      tag-resource @ resource= tags=
      test-connection-function @ id= if-match= stage= connection-object=
      test-function @ name= if-match= stage= event-object=
      untag-resource @ resource= tag-keys=
      update-anycast-ip-list @ id= ip-address-type= ipam-cidr-configs* if-match=
      update-cache-policy @ cache-policy-config= id= if-match=
      update-cloud-front-origin-access-identity @ cloud-front-origin-access-identity-config= id= if-match=
      update-connection-function @ id= if-match= connection-function-config= connection-function-code=
      update-connection-group @ id= ipv6-enabled! if-match= anycast-ip-list-id= enabled! viewer-fallback=
      update-continuous-deployment-policy @ continuous-deployment-policy-config= id= if-match=
      update-distribution @ distribution-config= id= if-match= default-root-object=
      update-distribution-tenant @ id= distribution-id= domains* customizations= parameters* connection-group-id= if-match= managed-certificate-request= enabled! on-domain-takeover=
      update-distribution-with-staging-config @ id= staging-distribution-id= if-match=
      update-domain-association @ domain= target-resource= if-match=
      update-field-level-encryption-config @ field-level-encryption-config= id= if-match=
      update-field-level-encryption-profile @ field-level-encryption-profile-config= id= if-match=
      update-function @ name= if-match= function-config= function-code=
      update-key-group @ key-group-config= id= if-match=
      update-key-value-store @ name= comment= if-match=
      update-origin-access-control @ origin-access-control-config= id= if-match=
      update-origin-request-policy @ origin-request-policy-config= id= if-match=
      update-public-key @ public-key-config= id= if-match=
      update-realtime-log-config @ end-points* fields* name= arn= sampling-rate=
      update-response-headers-policy @ response-headers-policy-config= id= if-match=
      update-streaming-distribution @ streaming-distribution-config= id= if-match=
      update-trust-store @ id= ca-certificates-bundle-source= use-client-certificate-ocsp-endpoint! if-match=
      update-vpc-origin @ vpc-origin-endpoint-config= id= if-match=
      verify-dns-configuration @ domain= identifier=
    cloudformation
      activate-organizations-access @
      activate-type @ type= public-type-arn= publisher-id= type-name= type-name-alias= auto-update! logging-config= execution-role-arn= version-bump= major-version=
      batch-describe-type-configurations @ type-configuration-identifiers*
      cancel-update-stack @ stack-name= client-request-token=
      continue-update-rollback @ stack-name= role-arn= resources-to-skip* client-request-token= force-rollback!
      create-change-set @ stack-name= template-body= template-url= use-previous-template! parameters* capabilities* resource-types* role-arn= rollback-configuration= notification-arns* tags* change-set-name= client-token= description= change-set-type= resources-to-import* include-nested-stacks! on-stack-failure= import-existing-resources! deployment-mode= deployment-config= disable-validation!
      create-generated-template @ resources* generated-template-name= stack-name= template-configuration=
      create-stack @ stack-name= template-body= template-url= parameters* disable-rollback! rollback-configuration= timeout-in-minutes= notification-arns* capabilities* resource-types* role-arn= on-failure= stack-policy-body= stack-policy-url= tags* client-request-token= enable-termination-protection! retain-except-on-create! deployment-config= disable-validation!
      create-stack-instances @ stack-set-name= accounts* deployment-targets= regions* parameter-overrides* operation-preferences= operation-id= call-as=
      create-stack-refactor @ description= enable-stack-creation! resource-mappings* stack-definitions*
      create-stack-set @ stack-set-name= description= template-body= template-url= stack-id= parameters* capabilities* tags* administration-role-arn= execution-role-name= permission-model= auto-deployment= call-as= client-request-token= managed-execution= execution-role-template-body= execution-role-template-url= stack-set-output-bucket=
      deactivate-organizations-access @
      deactivate-type @ type-name= type= arn=
      delete-change-set @ change-set-name= stack-name=
      delete-generated-template @ generated-template-name=
      delete-stack @ stack-name= retain-resources* role-arn= client-request-token= deletion-mode= deployment-config=
      delete-stack-instances @ stack-set-name= accounts* deployment-targets= regions* operation-preferences= retain-stacks! operation-id= call-as=
      delete-stack-set @ stack-set-name= call-as=
      delete-type-policy @ type= type-name=
      deploy template-file= stack-name= s3-bucket= force-upload s3-prefix= kms-key-id= parameter-overrides* capabilities* no-execute-changeset disable-rollback! role-arn= notification-arns* fail-on-empty-changeset! tags*
      deregister-type @ arn= type= type-name= version-id=
      describe-account-limits @ starting-token= max-items=
      describe-change-set @ change-set-name= stack-name= include-property-values! starting-token= max-items=
      describe-change-set-hooks @ change-set-name= stack-name= next-token= logical-resource-id=
      describe-events @ stack-name= change-set-name= operation-id= filters= starting-token= max-items=
      describe-generated-template @ generated-template-name=
      describe-organizations-access @ call-as=
      describe-publisher @ publisher-id=
      describe-resource-scan @ resource-scan-id=
      describe-stack-drift-detection-status @ stack-drift-detection-id=
      describe-stack-events @ stack-name= starting-token= max-items=
      describe-stack-instance @ stack-set-name= stack-instance-account= stack-instance-region= call-as=
      describe-stack-refactor @ stack-refactor-id=
      describe-stack-resource @ stack-name= logical-resource-id=
      describe-stack-resource-drifts @ stack-name= stack-resource-drift-status-filters* next-token= max-results=
      describe-stack-resources @ stack-name= logical-resource-id= physical-resource-id=
      describe-stack-set @ stack-set-name= call-as=
      describe-stack-set-operation @ stack-set-name= operation-id= call-as=
      describe-stacks @ stack-name= starting-token= max-items=
      describe-type @ type= type-name= arn= version-id= publisher-id= public-version-number=
      describe-type-registration @ registration-token=
      detect-stack-drift @ stack-name= logical-resource-ids*
      detect-stack-resource-drift @ stack-name= logical-resource-id=
      detect-stack-set-drift @ stack-set-name= operation-preferences= operation-id= call-as=
      estimate-template-cost @ template-body= template-url= parameters*
      execute-change-set @ change-set-name= stack-name= client-request-token= disable-rollback! retain-except-on-create!
      execute-stack-refactor @ stack-refactor-id=
      get-generated-template @ format= generated-template-name=
      get-hook-result @ hook-result-id=
      get-stack-policy @ stack-name=
      get-template @ stack-name= change-set-name= template-stage=
      get-template-summary @ template-body= template-url= stack-name= stack-set-name= call-as= template-summary-config=
      get-type-policy @ type= type-name=
      import-stacks-to-stack-set @ stack-set-name= stack-ids* stack-ids-url= organizational-unit-ids* operation-preferences= operation-id= call-as=
      list-change-sets @ stack-name= starting-token= max-items=
      list-exports @ starting-token= max-items=
      list-generated-templates @ starting-token= page-size= max-items=
      list-hook-results @ target-type= target-id= type-arn= status= next-token= hook-category=
      list-imports @ export-name= starting-token= max-items=
      list-resource-scan-related-resources @ resource-scan-id= resources* starting-token= page-size= max-items=
      list-resource-scan-resources @ resource-scan-id= resource-identifier= resource-type-prefix= tag-key= tag-value= starting-token= page-size= max-items=
      list-resource-scans @ scan-type-filter= starting-token= page-size= max-items=
      list-stack-instance-resource-drifts @ stack-set-name= next-token= max-results= stack-instance-resource-drift-statuses* stack-instance-account= stack-instance-region= operation-id= call-as=
      list-stack-instances @ stack-set-name= filters* stack-instance-account= stack-instance-region= call-as= starting-token= page-size= max-items=
      list-stack-refactor-actions @ stack-refactor-id= starting-token= page-size= max-items=
      list-stack-refactors @ execution-status-filter* starting-token= page-size= max-items=
      list-stack-resources @ stack-name= starting-token= max-items=
      list-stack-set-auto-deployment-targets @ stack-set-name= next-token= max-results= call-as=
      list-stack-set-operation-results @ stack-set-name= operation-id= call-as= filters* starting-token= page-size= max-items=
      list-stack-set-operations @ stack-set-name= call-as= starting-token= page-size= max-items=
      list-stack-sets @ status= call-as= starting-token= page-size= max-items=
      list-stacks @ stack-status-filter* starting-token= max-items=
      list-type-registrations @ type= type-name= type-arn= registration-status-filter= max-results= next-token=
      list-type-versions @ type= type-name= arn= max-results= next-token= deprecated-status= publisher-id=
      list-types @ visibility= provisioning-type= deprecated-status= type= filters= starting-token= page-size= max-items=
      package template-file= s3-bucket= s3-prefix= kms-key-id= output-template-file= use-json force-upload metadata=
      publish-type @ type= arn= type-name= public-version-number=
      put-type-policy @ type= type-name= policy-document=
      record-handler-progress @ bearer-token= operation-status= current-operation-status= status-message= error-code= resource-model= client-request-token=
      register-publisher @ accept-terms-and-conditions! connection-arn=
      register-type @ type= type-name= schema-handler-package= logging-config= execution-role-arn= client-request-token=
      remove-alias @ alias-name=
      rollback-stack @ stack-name= role-arn= client-request-token= retain-except-on-create! deployment-config=
      set-alias @ stack-name= alias-name=
      set-stack-policy @ stack-name= stack-policy-body= stack-policy-url=
      set-type-configuration @ type-arn= configuration= configuration-alias= type-name= type=
      set-type-default-version @ arn= type= type-name= version-id=
      signal-resource @ stack-name= logical-resource-id= unique-id= status=
      start-resource-scan @ client-request-token= scan-filters*
      stop-stack-set-operation @ stack-set-name= operation-id= call-as=
      test-type @ arn= type= type-name= version-id= log-delivery-bucket=
      update-generated-template @ generated-template-name= new-generated-template-name= add-resources* remove-resources* refresh-all-resources! template-configuration=
      update-stack @ stack-name= template-body= template-url= use-previous-template! stack-policy-during-update-body= stack-policy-during-update-url= parameters* capabilities* resource-types* role-arn= rollback-configuration= stack-policy-body= stack-policy-url= notification-arns* tags* disable-rollback! client-request-token= retain-except-on-create! deployment-config= disable-validation!
      update-stack-instances @ stack-set-name= accounts* deployment-targets= regions* parameter-overrides* operation-preferences= operation-id= call-as=
      update-stack-set @ stack-set-name= description= template-body= template-url= use-previous-template! parameters* capabilities* tags* operation-preferences= administration-role-arn= execution-role-name= deployment-targets= permission-model= auto-deployment= operation-id= accounts* regions* call-as= managed-execution= execution-role-template-body= execution-role-template-url= use-admin-execution-role! stack-set-output-bucket=
      update-termination-protection @ enable-termination-protection! stack-name=
      validate-template @ template-body= template-url=
    rds
      add-db-cluster-to-db-cluster-group @ db-cluster-group-identifier= db-cluster-identifier= db-cluster-group-upgrade-wave=
      add-option-to-option-group @ option-group-name= apply-immediately! options*
      add-role-to-db-cluster @ db-cluster-identifier= role-arn= feature-name=
      add-role-to-db-instance @ db-instance-identifier= role-arn= feature-name=
      add-source-identifier-to-subscription @ subscription-name= source-identifier=
      add-tags-to-resource @ resource-name= tags*
      apply-pending-maintenance-action @ resource-identifier= apply-action= opt-in-type=
      authorize-db-security-group-ingress @ db-security-group-name= cidrip= ec2-security-group-name= ec2-security-group-id= ec2-security-group-owner-id=
      backtrack-db-cluster @ db-cluster-identifier= backtrack-to= force! use-earliest-time-on-point-in-time-unavailable!
      cancel-db-capacity-reservation @ db-capacity-reservation-identifier=
      cancel-export-task @ export-task-identifier=
      copy-db-cluster-parameter-group @ source-db-cluster-parameter-group-identifier= target-db-cluster-parameter-group-identifier= target-db-cluster-parameter-group-description= tags*
      copy-db-cluster-snapshot @ source-db-cluster-snapshot-identifier= target-db-cluster-snapshot-identifier= kms-key-id= pre-signed-url= copy-tags! tags* source-region=
      copy-db-parameter-group @ source-db-parameter-group-identifier= target-db-parameter-group-identifier= target-db-parameter-group-description= tags*
      copy-db-snapshot @ source-db-snapshot-identifier= target-db-snapshot-identifier= kms-key-id= tags* copy-tags! pre-signed-url= option-group-name= target-custom-availability-zone= snapshot-target= copy-option-group! snapshot-availability-zone= tag-specifications* source-region=
      copy-option-group @ source-option-group-identifier= target-option-group-identifier= target-option-group-description= tags*
      create-blue-green-deployment @ blue-green-deployment-name= source= target-engine-version= target-db-parameter-group-name= target-db-cluster-parameter-group-name= tags* target-db-instance-class= upgrade-target-storage-config! target-iops= target-storage-type= target-allocated-storage= target-storage-throughput= target-resource-configurations*
      create-branch @ branch-name= scaling-configuration= source-branch-name= source-db-cluster-identifier= tags* ttl-seconds=
      create-custom-db-engine-version @ engine= engine-version= database-installation-files-s3-bucket-name= database-installation-files-s3-prefix= database-installation-files* image-id= kms-key-id= source-custom-db-engine-version-identifier= use-aws-provided-latest-image! description= manifest= tags*
      create-data-group @ db-cluster-identifier= data-group-name= kms-key-id= additional-encryption-context= enable-endpoint! data-group-endpoint-name= tags*
      create-db-capacity-reservation @ db-capacity-reservation-name= db-instance-class= engine= capacity-per-availability-zone= availability-zones* end-date= start-date= commitment-duration= license-model= tags*
      create-db-cluster @ availability-zones* backup-retention-period= character-set-name= database-name= db-cluster-identifier= db-cluster-parameter-group-name= vpc-security-group-ids* db-subnet-group-name= engine= engine-version= port= master-username= master-user-password= option-group-name= preferred-backup-window= preferred-maintenance-window= replication-source-identifier= tags* storage-encrypted! kms-key-id= pre-signed-url= enable-iam-database-authentication! backtrack-window= enable-cloudwatch-logs-exports* engine-mode= scaling-configuration= rds-custom-cluster-configuration= db-cluster-instance-class= allocated-storage= storage-type= iops= publicly-accessible! auto-minor-version-upgrade! deletion-protection! global-cluster-identifier= enable-http-endpoint! copy-tags-to-snapshot! domain= domain-iam-role-name= enable-global-write-forwarding! network-type= serverless-v2-scaling-configuration= monitoring-interval= monitoring-role-arn= database-insights-mode= enable-performance-insights! performance-insights-kms-key-id= performance-insights-retention-period= enable-limitless-database! cluster-scalability-type= db-system-id= manage-master-user-password! enable-local-write-forwarding! master-user-secret-kms-key-id= ca-certificate-identifier= engine-lifecycle-support= tag-specifications* master-user-authentication-type= enable-vpc-networking! with-express-configuration! enable-internet-access-gateway! associated-roles* source-region=
      create-db-cluster-endpoint @ db-cluster-identifier= db-cluster-endpoint-identifier= endpoint-type= static-members* excluded-members* tags*
      create-db-cluster-group @ db-cluster-group-identifier= engine= preferred-maintenance-window= copy-tags-to-snapshot! preferred-backup-window= backup-retention-period= deletion-protection! enable-routing! routing-endpoint-configuration= tags* tag-specifications* admin-username= admin-user-password=
      create-db-cluster-group-snapshot @ db-cluster-group-identifier= db-cluster-group-snapshot-identifier= tags*
      create-db-cluster-parameter-group @ db-cluster-parameter-group-name= db-parameter-group-family= description= tags*
      create-db-cluster-snapshot @ db-cluster-snapshot-identifier= db-cluster-identifier= tags*
      create-db-instance @ db-name= db-instance-identifier= allocated-storage= db-instance-class= engine= master-username= master-user-password= db-security-groups* vpc-security-group-ids* availability-zone= db-subnet-group-name= preferred-maintenance-window= db-parameter-group-name= backup-retention-period= preferred-backup-window= port= multi-az! engine-version= auto-minor-version-upgrade! license-model= iops= storage-throughput= option-group-name= character-set-name= nchar-character-set-name= publicly-accessible! tags* db-cluster-identifier= storage-type= tde-credential-arn= tde-credential-password= storage-encrypted! kms-key-id= domain= domain-fqdn= domain-ou= domain-auth-secret-arn= domain-dns-ips* copy-tags-to-snapshot! monitoring-interval= monitoring-role-arn= domain-iam-role-name= promotion-tier= timezone= enable-iam-database-authentication! database-insights-mode= enable-performance-insights! performance-insights-kms-key-id= performance-insights-retention-period= enable-cloudwatch-logs-exports* processor-features* deletion-protection! max-allocated-storage= enable-customer-owned-ip! network-type= backup-target= custom-iam-instance-profile= db-system-id= ca-certificate-identifier= manage-master-user-password! master-user-secret-kms-key-id= multi-tenant! dedicated-log-volume! engine-lifecycle-support= additional-storage-volumes* tag-specifications* db-capacity-reservation-identifier= master-user-authentication-type=
      create-db-instance-read-replica @ db-instance-identifier= source-db-instance-identifier= db-instance-class= availability-zone= port= multi-az! auto-minor-version-upgrade! iops= storage-throughput= option-group-name= db-parameter-group-name= publicly-accessible! tags* db-subnet-group-name= vpc-security-group-ids* storage-type= copy-tags-to-snapshot! monitoring-interval= monitoring-role-arn= kms-key-id= pre-signed-url= enable-iam-database-authentication! database-insights-mode= enable-performance-insights! performance-insights-kms-key-id= performance-insights-retention-period= enable-cloudwatch-logs-exports* processor-features* use-default-processor-features! deletion-protection! domain= domain-iam-role-name= domain-fqdn= domain-ou= domain-auth-secret-arn= domain-dns-ips* replica-mode= enable-customer-owned-ip! network-type= max-allocated-storage= backup-target= custom-iam-instance-profile= allocated-storage= source-db-cluster-identifier= dedicated-log-volume! upgrade-storage-config! ca-certificate-identifier= additional-storage-volumes* tag-specifications* db-capacity-reservation-identifier= source-region=
      create-db-parameter-group @ db-parameter-group-name= db-parameter-group-family= description= tags*
      create-db-proxy @ db-proxy-name= engine-family= default-auth-scheme= auth* role-arn= vpc-subnet-ids* vpc-security-group-ids* require-tls! idle-client-timeout= debug-logging! tags* endpoint-network-type= target-connection-network-type=
      create-db-proxy-endpoint @ db-proxy-name= db-proxy-endpoint-name= vpc-subnet-ids* vpc-security-group-ids* target-role= tags* endpoint-network-type=
      create-db-security-group @ db-security-group-name= db-security-group-description= tags*
      create-db-shard-group @ db-shard-group-identifier= db-cluster-identifier= compute-redundancy= max-acu= min-acu= publicly-accessible! tags*
      create-db-snapshot @ db-snapshot-identifier= db-instance-identifier= tags*
      create-db-subnet-group @ db-subnet-group-name= db-subnet-group-description= subnet-ids* tags*
      create-event-subscription @ subscription-name= sns-topic-arn= source-type= event-categories* source-ids* enabled! tags*
      create-global-cluster @ global-cluster-identifier= source-db-cluster-identifier= engine= engine-version= engine-lifecycle-support= deletion-protection! database-name= storage-encrypted! tags*
      create-integration @ source-arn= target-arn= integration-name= kms-key-id= additional-encryption-context= tags* data-filter= description= data-rules=
      create-option-group @ option-group-name= engine-name= major-engine-version= option-group-description= tags*
      create-tenant-database @ db-instance-identifier= tenant-db-name= master-username= master-user-password= character-set-name= nchar-character-set-name= manage-master-user-password! master-user-secret-kms-key-id= tags*
      delete-blue-green-deployment @ blue-green-deployment-identifier= delete-target!
      delete-branch @ branch-name= db-cluster-identifier=
      delete-custom-db-engine-version @ engine= engine-version=
      delete-data-group @ data-group-identifier=
      delete-db-cluster @ db-cluster-identifier= skip-final-snapshot! final-db-snapshot-identifier= delete-automated-backups! delete-db-instances!
      delete-db-cluster-automated-backup @ db-cluster-resource-id=
      delete-db-cluster-endpoint @ db-cluster-endpoint-identifier=
      delete-db-cluster-group @ db-cluster-group-identifier= delete-automated-backups!
      delete-db-cluster-group-automated-backup @ db-cluster-group-resource-id=
      delete-db-cluster-group-snapshot @ db-cluster-group-snapshot-identifier=
      delete-db-cluster-parameter-group @ db-cluster-parameter-group-name=
      delete-db-cluster-snapshot @ db-cluster-snapshot-identifier=
      delete-db-instance @ db-instance-identifier= skip-final-snapshot! final-db-snapshot-identifier= delete-automated-backups!
      delete-db-instance-automated-backup @ dbi-resource-id= db-instance-automated-backups-arn=
      delete-db-parameter-group @ db-parameter-group-name=
      delete-db-proxy @ db-proxy-name=
      delete-db-proxy-endpoint @ db-proxy-endpoint-name=
      delete-db-security-group @ db-security-group-name=
      delete-db-shard-group @ db-shard-group-identifier=
      delete-db-snapshot @ db-snapshot-identifier=
      delete-db-subnet-group @ db-subnet-group-name=
      delete-event-subscription @ subscription-name=
      delete-global-cluster @ global-cluster-identifier=
      delete-integration @ integration-identifier=
      delete-option-group @ option-group-name=
      delete-tenant-database @ db-instance-identifier= tenant-db-name= skip-final-snapshot! final-db-snapshot-identifier=
      deregister-db-proxy-targets @ db-proxy-name= target-group-name= db-instance-identifiers* db-cluster-identifiers*
      describe-account-attributes @
      describe-blue-green-deployments @ blue-green-deployment-identifier= filters* starting-token= page-size= max-items=
      describe-branches @ branch-name= db-cluster-identifier= filters* starting-token= page-size= max-items=
      describe-certificates @ certificate-identifier= filters* starting-token= page-size= max-items=
      describe-data-group-restore-windows @ data-group-identifier= db-cluster-automated-backups-arn= restore-to-time= starting-token= page-size= max-items=
      describe-data-groups @ data-group-identifier= db-cluster-identifier= filters* starting-token= page-size= max-items=
      describe-db-capacity-reservations @ db-capacity-reservation-identifier= filters* starting-token= page-size= max-items=
      describe-db-cluster-automated-backups @ db-cluster-resource-id= db-cluster-identifier= filters* starting-token= page-size= max-items=
      describe-db-cluster-backtracks @ db-cluster-identifier= backtrack-identifier= filters* starting-token= page-size= max-items=
      describe-db-cluster-endpoints @ db-cluster-identifier= db-cluster-endpoint-identifier= filters* starting-token= page-size= max-items=
      describe-db-cluster-group-automated-backup-members @ db-cluster-group-identifier= db-cluster-group-resource-id= db-cluster-resource-id= restore-to-time= starting-token= page-size= max-items=
      describe-db-cluster-group-automated-backups @ db-cluster-group-identifier= db-cluster-group-resource-id= filters* starting-token= page-size= max-items=
      describe-db-cluster-group-snapshots @ db-cluster-group-identifier= db-cluster-group-snapshot-identifier= snapshot-type= filters* starting-token= page-size= max-items=
      describe-db-cluster-groups @ db-cluster-group-identifier= filters* starting-token= page-size= max-items=
      describe-db-cluster-parameter-groups @ db-cluster-parameter-group-name= filters* starting-token= page-size= max-items=
      describe-db-cluster-parameters @ db-cluster-parameter-group-name= source= filters* starting-token= page-size= max-items=
      describe-db-cluster-snapshot-attributes @ db-cluster-snapshot-identifier=
      describe-db-cluster-snapshot-data-groups @ db-cluster-snapshot-identifier= data-group-identifier= starting-token= page-size= max-items=
      describe-db-cluster-snapshots @ db-cluster-identifier= db-cluster-snapshot-identifier= snapshot-type= filters* include-shared! include-public! db-cluster-resource-id= starting-token= page-size= max-items=
      describe-db-clusters @ db-cluster-identifier= filters* include-shared! starting-token= page-size= max-items=
      describe-db-engine-versions @ engine= engine-version= db-parameter-group-family= filters* default-only! list-supported-character-sets! list-supported-timezones! include-all! starting-token= page-size= max-items=
      describe-db-instance-automated-backups @ dbi-resource-id= db-instance-identifier= filters* db-instance-automated-backups-arn= starting-token= page-size= max-items=
      describe-db-instances @ db-instance-identifier= filters* starting-token= page-size= max-items=
      describe-db-log-files @ db-instance-identifier= filename-contains= file-last-written= file-size= filters* starting-token= page-size= max-items=
      describe-db-major-engine-versions @ engine= major-engine-version= starting-token= page-size= max-items=
      describe-db-parameter-groups @ db-parameter-group-name= filters* starting-token= page-size= max-items=
      describe-db-parameters @ db-parameter-group-name= source= filters* starting-token= page-size= max-items=
      describe-db-proxies @ db-proxy-name= filters* starting-token= page-size= max-items=
      describe-db-proxy-endpoints @ db-proxy-name= db-proxy-endpoint-name= filters* starting-token= page-size= max-items=
      describe-db-proxy-target-groups @ db-proxy-name= target-group-name= filters* starting-token= page-size= max-items=
      describe-db-proxy-targets @ db-proxy-name= target-group-name= filters* starting-token= page-size= max-items=
      describe-db-recommendations @ last-updated-after= last-updated-before= locale= filters* starting-token= page-size= max-items=
      describe-db-security-groups @ db-security-group-name= filters* starting-token= page-size= max-items=
      describe-db-shard-groups @ db-shard-group-identifier= filters* marker= max-records=
      describe-db-snapshot-attributes @ db-snapshot-identifier=
      describe-db-snapshot-tenant-databases @ db-instance-identifier= db-snapshot-identifier= snapshot-type= filters* dbi-resource-id= starting-token= page-size= max-items=
      describe-db-snapshots @ db-instance-identifier= db-snapshot-identifier= snapshot-type= filters* include-shared! include-public! dbi-resource-id= starting-token= page-size= max-items=
      describe-db-subnet-groups @ db-subnet-group-name= filters* starting-token= page-size= max-items=
      describe-engine-default-cluster-parameters @ db-parameter-group-family= filters* starting-token= page-size= max-items=
      describe-engine-default-parameters @ db-parameter-group-family= filters* starting-token= page-size= max-items=
      describe-event-categories @ source-type= filters*
      describe-event-subscriptions @ subscription-name= filters* starting-token= page-size= max-items=
      describe-events @ source-identifier= source-type= start-time= end-time= duration= event-categories* filters* starting-token= page-size= max-items=
      describe-export-tasks @ export-task-identifier= source-arn= filters* source-type= starting-token= page-size= max-items=
      describe-global-clusters @ global-cluster-identifier= filters* starting-token= page-size= max-items=
      describe-integrations @ integration-identifier= filters* starting-token= page-size= max-items=
      describe-option-group-options @ engine-name= major-engine-version= filters* starting-token= page-size= max-items=
      describe-option-groups @ option-group-name= filters* engine-name= major-engine-version= starting-token= page-size= max-items=
      describe-orderable-db-instance-options @ engine= engine-version= db-instance-class= license-model= availability-zone-group= vpc! filters* starting-token= page-size= max-items=
      describe-pending-maintenance-actions @ resource-identifier= filters* starting-token= page-size= max-items=
      describe-reserved-db-instances @ reserved-db-instance-id= reserved-db-instances-offering-id= db-instance-class= duration= product-description= offering-type= multi-az! lease-id= filters* starting-token= page-size= max-items=
      describe-reserved-db-instances-offerings @ reserved-db-instances-offering-id= db-instance-class= duration= product-description= offering-type= multi-az! filters* starting-token= page-size= max-items=
      describe-serverless-v2-platform-versions @ serverless-v2-platform-version= engine= filters* default-only! include-all! starting-token= page-size= max-items=
      describe-source-regions @ region-name= filters* starting-token= page-size= max-items=
      describe-tenant-databases @ db-instance-identifier= tenant-db-name= filters* starting-token= page-size= max-items=
      describe-valid-db-instance-modifications @ db-instance-identifier=
      disable-http-endpoint @ resource-arn=
      download-db-log-file-portion @ db-instance-identifier= log-file-name= starting-token= page-size= max-items=
      enable-http-endpoint @ resource-arn=
      failover-db-cluster @ db-cluster-identifier= target-db-instance-identifier=
      failover-global-cluster @ global-cluster-identifier= target-db-cluster-identifier= allow-data-loss! switchover!
      generate-db-auth-token hostname= port= username=
      list-tags-for-resource @ resource-name= filters*
      modify-activity-stream @ resource-arn= audit-policy-state=
      modify-certificates @ certificate-identifier= remove-customer-override!
      modify-current-db-cluster-capacity @ db-cluster-identifier= capacity= seconds-before-timeout= timeout-action=
      modify-custom-db-engine-version @ engine= engine-version= description= status=
      modify-data-group @ data-group-identifier= enable-endpoint! data-group-endpoint-name=
      modify-db-capacity-reservation @ db-capacity-reservation-identifier= capacity-per-availability-zone= end-date-type= end-date=
      modify-db-cluster @ db-cluster-identifier= new-db-cluster-identifier= apply-immediately! backup-retention-period= db-cluster-parameter-group-name= vpc-security-group-ids* port= master-user-password= option-group-name= preferred-backup-window= preferred-maintenance-window= enable-iam-database-authentication! backtrack-window= cloudwatch-logs-export-configuration= engine-version= allow-major-version-upgrade! db-instance-parameter-group-name= domain= domain-iam-role-name= scaling-configuration= deletion-protection! enable-http-endpoint! copy-tags-to-snapshot! enable-global-write-forwarding! db-cluster-instance-class= allocated-storage= storage-type= iops= auto-minor-version-upgrade! network-type= serverless-v2-scaling-configuration= monitoring-interval= monitoring-role-arn= database-insights-mode= enable-performance-insights! performance-insights-kms-key-id= performance-insights-retention-period= manage-master-user-password! rotate-master-user-password! enable-local-write-forwarding! master-user-secret-kms-key-id= engine-mode= allow-engine-mode-change! aws-backup-recovery-point-arn= enable-limitless-database! ca-certificate-identifier= master-user-authentication-type= engine-lifecycle-support= enable-internet-access-gateway! enable-vpc-networking! db-subnet-group-name= db-cluster-group-upgrade-wave=
      modify-db-cluster-endpoint @ db-cluster-endpoint-identifier= endpoint-type= static-members* excluded-members*
      modify-db-cluster-group @ db-cluster-group-identifier= preferred-maintenance-window= preferred-backup-window= backup-retention-period= copy-tags-to-snapshot! deletion-protection! enable-routing! routing-endpoint-configuration= engine-version= apply-immediately! admin-username= admin-user-password=
      modify-db-cluster-parameter-group @ db-cluster-parameter-group-name= parameters*
      modify-db-cluster-snapshot-attribute @ db-cluster-snapshot-identifier= attribute-name= values-to-add* values-to-remove*
      modify-db-instance @ db-instance-identifier= allocated-storage= db-instance-class= db-subnet-group-name= db-security-groups* vpc-security-group-ids* apply-immediately! master-user-password= db-parameter-group-name= backup-retention-period= preferred-backup-window= preferred-maintenance-window= multi-az! engine-version= allow-major-version-upgrade! auto-minor-version-upgrade! license-model= iops= storage-throughput= option-group-name= new-db-instance-identifier= storage-type= tde-credential-arn= tde-credential-password= ca-certificate-identifier= domain= domain-fqdn= domain-ou= domain-auth-secret-arn= domain-dns-ips* disable-domain! copy-tags-to-snapshot! monitoring-interval= db-port-number= publicly-accessible! monitoring-role-arn= domain-iam-role-name= promotion-tier= enable-iam-database-authentication! database-insights-mode= enable-performance-insights! performance-insights-kms-key-id= performance-insights-retention-period= cloudwatch-logs-export-configuration= processor-features* use-default-processor-features! deletion-protection! max-allocated-storage= certificate-rotation-restart! replica-mode= automation-mode= resume-full-automation-mode-minutes= enable-customer-owned-ip! network-type= aws-backup-recovery-point-arn= manage-master-user-password! rotate-master-user-password! master-user-secret-kms-key-id= multi-tenant! dedicated-log-volume! engine= additional-storage-volumes* db-capacity-reservation-identifier= tag-specifications* master-user-authentication-type= engine-lifecycle-support=
      modify-db-parameter-group @ db-parameter-group-name= parameters*
      modify-db-proxy @ db-proxy-name= new-db-proxy-name= default-auth-scheme= auth* require-tls! idle-client-timeout= debug-logging! role-arn= security-groups*
      modify-db-proxy-endpoint @ db-proxy-endpoint-name= new-db-proxy-endpoint-name= vpc-security-group-ids*
      modify-db-proxy-target-group @ target-group-name= db-proxy-name= connection-pool-config= new-name=
      modify-db-recommendation @ recommendation-id= locale= status= recommended-action-updates*
      modify-db-shard-group @ db-shard-group-identifier= max-acu= min-acu= compute-redundancy=
      modify-db-snapshot @ db-snapshot-identifier= engine-version= option-group-name=
      modify-db-snapshot-attribute @ db-snapshot-identifier= attribute-name= values-to-add* values-to-remove*
      modify-db-subnet-group @ db-subnet-group-name= db-subnet-group-description= subnet-ids*
      modify-event-subscription @ subscription-name= sns-topic-arn= source-type= event-categories* enabled!
      modify-global-cluster @ global-cluster-identifier= new-global-cluster-identifier= deletion-protection! engine-version= allow-major-version-upgrade!
      modify-integration @ integration-identifier= integration-name= data-filter= description= data-rules=
      modify-tenant-database @ db-instance-identifier= tenant-db-name= master-user-password= new-tenant-db-name= manage-master-user-password! rotate-master-user-password! master-user-secret-kms-key-id=
      move-data-group @ data-group-identifier= move-operation= target-db-cluster-identifier=
      promote-read-replica @ db-instance-identifier= backup-retention-period= preferred-backup-window= tag-specifications*
      promote-read-replica-db-cluster @ db-cluster-identifier=
      purchase-reserved-db-instances-offering @ reserved-db-instances-offering-id= reserved-db-instance-id= db-instance-count= tags*
      reboot-db-cluster @ db-cluster-identifier=
      reboot-db-instance @ db-instance-identifier= force-failover!
      reboot-db-shard-group @ db-shard-group-identifier=
      register-db-proxy-targets @ db-proxy-name= target-group-name= db-instance-identifiers* db-cluster-identifiers*
      remove-db-cluster-from-db-cluster-group @ db-cluster-group-identifier= db-cluster-identifier=
      remove-from-global-cluster @ global-cluster-identifier= db-cluster-identifier=
      remove-option-from-option-group @ option-group-name= apply-immediately! options*
      remove-role-from-db-cluster @ db-cluster-identifier= role-arn= feature-name=
      remove-role-from-db-instance @ db-instance-identifier= role-arn= feature-name=
      remove-source-identifier-from-subscription @ subscription-name= source-identifier=
      remove-tags-from-resource @ resource-name= tag-keys*
      reset-db-cluster-parameter-group @ db-cluster-parameter-group-name= reset-all-parameters! parameters*
      reset-db-parameter-group @ db-parameter-group-name= reset-all-parameters! parameters*
      restore-db-cluster-from-s3 @ availability-zones* backup-retention-period= character-set-name= database-name= db-cluster-identifier= db-cluster-parameter-group-name= vpc-security-group-ids* db-subnet-group-name= engine= engine-version= port= master-username= master-user-password= option-group-name= preferred-backup-window= preferred-maintenance-window= tags* storage-encrypted! kms-key-id= enable-iam-database-authentication! source-engine= source-engine-version= s3-bucket-name= s3-prefix= s3-ingestion-role-arn= backtrack-window= enable-cloudwatch-logs-exports* deletion-protection! copy-tags-to-snapshot! domain= domain-iam-role-name= storage-type= network-type= serverless-v2-scaling-configuration= manage-master-user-password! master-user-secret-kms-key-id= engine-lifecycle-support= tag-specifications* associated-roles*
      restore-db-cluster-from-snapshot @ availability-zones* db-cluster-identifier= snapshot-identifier= engine= engine-version= port= db-subnet-group-name= database-name= option-group-name= vpc-security-group-ids* tags* kms-key-id= enable-iam-database-authentication! backtrack-window= enable-cloudwatch-logs-exports* engine-mode= scaling-configuration= db-cluster-parameter-group-name= deletion-protection! copy-tags-to-snapshot! domain= domain-iam-role-name= db-cluster-instance-class= storage-type= iops= publicly-accessible! network-type= serverless-v2-scaling-configuration= rds-custom-cluster-configuration= monitoring-interval= monitoring-role-arn= enable-performance-insights! performance-insights-kms-key-id= performance-insights-retention-period= backup-retention-period= preferred-backup-window= engine-lifecycle-support= tag-specifications* enable-vpc-networking! enable-internet-access-gateway! associated-roles* data-group-restore-configurations*
      restore-db-cluster-group-from-snapshot @ db-cluster-group-identifier= member-cluster-provisioning-configuration= member-cluster-overrides* preferred-maintenance-window= copy-tags-to-snapshot! preferred-backup-window= backup-retention-period= deletion-protection! enable-routing! routing-endpoint-configuration= tags* tag-specifications* admin-username= admin-user-password= db-cluster-group-snapshot-identifier=
      restore-db-cluster-group-to-point-in-time @ db-cluster-group-identifier= member-cluster-provisioning-configuration= member-cluster-overrides* preferred-maintenance-window= copy-tags-to-snapshot! preferred-backup-window= backup-retention-period= deletion-protection! enable-routing! routing-endpoint-configuration= tags* tag-specifications* admin-username= admin-user-password= source-db-cluster-group-identifier= source-db-cluster-group-resource-id= restore-to-time= use-latest-restorable-time!
      restore-db-cluster-to-point-in-time @ db-cluster-identifier= restore-type= source-db-cluster-identifier= restore-to-time= use-latest-restorable-time! port= db-subnet-group-name= option-group-name= vpc-security-group-ids* tags* kms-key-id= enable-iam-database-authentication! backtrack-window= enable-cloudwatch-logs-exports* db-cluster-parameter-group-name= deletion-protection! copy-tags-to-snapshot! domain= domain-iam-role-name= db-cluster-instance-class= storage-type= publicly-accessible! iops= network-type= source-db-cluster-resource-id= serverless-v2-scaling-configuration= scaling-configuration= engine-mode= rds-custom-cluster-configuration= monitoring-interval= monitoring-role-arn= enable-performance-insights! performance-insights-kms-key-id= performance-insights-retention-period= backup-retention-period= preferred-backup-window= engine-lifecycle-support= tag-specifications* enable-vpc-networking! enable-internet-access-gateway! associated-roles* data-group-restore-configurations*
      restore-db-instance-from-db-snapshot @ db-instance-identifier= db-snapshot-identifier= db-instance-class= port= availability-zone= db-subnet-group-name= multi-az! publicly-accessible! auto-minor-version-upgrade! license-model= db-name= engine= iops= storage-throughput= option-group-name= tags* storage-type= tde-credential-arn= tde-credential-password= vpc-security-group-ids* domain= domain-fqdn= domain-ou= domain-auth-secret-arn= domain-dns-ips* copy-tags-to-snapshot! domain-iam-role-name= enable-iam-database-authentication! enable-cloudwatch-logs-exports* processor-features* use-default-processor-features! db-parameter-group-name= deletion-protection! enable-customer-owned-ip! network-type= backup-target= custom-iam-instance-profile= allocated-storage= db-cluster-snapshot-identifier= backup-retention-period= preferred-backup-window= db-capacity-reservation-identifier= dedicated-log-volume! ca-certificate-identifier= engine-lifecycle-support= additional-storage-volumes* tag-specifications* kms-key-id= manage-master-user-password! master-user-secret-kms-key-id=
      restore-db-instance-from-s3 @ db-name= db-instance-identifier= allocated-storage= db-instance-class= engine= master-username= master-user-password= db-security-groups* vpc-security-group-ids* availability-zone= db-subnet-group-name= preferred-maintenance-window= db-parameter-group-name= backup-retention-period= preferred-backup-window= port= multi-az! engine-version= auto-minor-version-upgrade! license-model= iops= storage-throughput= option-group-name= publicly-accessible! tags* storage-type= storage-encrypted! kms-key-id= copy-tags-to-snapshot! monitoring-interval= monitoring-role-arn= enable-iam-database-authentication! source-engine= source-engine-version= s3-bucket-name= s3-prefix= s3-ingestion-role-arn= database-insights-mode= enable-performance-insights! performance-insights-kms-key-id= performance-insights-retention-period= enable-cloudwatch-logs-exports* processor-features* use-default-processor-features! deletion-protection! max-allocated-storage= network-type= manage-master-user-password! master-user-secret-kms-key-id= db-capacity-reservation-identifier= dedicated-log-volume! ca-certificate-identifier= engine-lifecycle-support= additional-storage-volumes* tag-specifications*
      restore-db-instance-to-point-in-time @ source-db-instance-identifier= target-db-instance-identifier= restore-time= use-latest-restorable-time! db-instance-class= port= availability-zone= db-subnet-group-name= multi-az! publicly-accessible! auto-minor-version-upgrade! license-model= db-name= engine= iops= storage-throughput= option-group-name= copy-tags-to-snapshot! tags* storage-type= tde-credential-arn= tde-credential-password= vpc-security-group-ids* domain= domain-iam-role-name= domain-fqdn= domain-ou= domain-auth-secret-arn= domain-dns-ips* enable-iam-database-authentication! enable-cloudwatch-logs-exports* processor-features* use-default-processor-features! db-parameter-group-name= deletion-protection! source-dbi-resource-id= max-allocated-storage= enable-customer-owned-ip! network-type= source-db-instance-automated-backups-arn= backup-target= custom-iam-instance-profile= allocated-storage= backup-retention-period= preferred-backup-window= db-capacity-reservation-identifier= dedicated-log-volume! ca-certificate-identifier= engine-lifecycle-support= additional-storage-volumes* tag-specifications* kms-key-id= manage-master-user-password! master-user-secret-kms-key-id=
      resync-integration @ integration-identifier= tables* full-resync!
      revoke-db-security-group-ingress @ db-security-group-name= cidrip= ec2-security-group-name= ec2-security-group-id= ec2-security-group-owner-id=
      start-activity-stream @ resource-arn= mode= kms-key-id= apply-immediately! engine-native-audit-fields-included!
      start-db-cluster @ db-cluster-identifier=
      start-db-instance @ db-instance-identifier= db-capacity-reservation-identifier=
      start-db-instance-automated-backups-replication @ source-db-instance-arn= backup-retention-period= kms-key-id= pre-signed-url= tags* source-region=
      start-export-task @ export-task-identifier= source-arn= s3-bucket-name= iam-role-arn= kms-key-id= s3-prefix= export-only*
      stop-activity-stream @ resource-arn= apply-immediately!
      stop-db-cluster @ db-cluster-identifier=
      stop-db-instance @ db-instance-identifier= db-snapshot-identifier= detach-from-db-capacity-reservation!
      stop-db-instance-automated-backups-replication @ source-db-instance-arn=
      switchover-blue-green-deployment @ blue-green-deployment-identifier= switchover-timeout=
      switchover-global-cluster @ global-cluster-identifier= target-db-cluster-identifier=
      switchover-read-replica @ db-instance-identifier=
    dynamodb
      batch-execute-statement @ statements* return-consumed-capacity=
      batch-get-item @ request-items= return-consumed-capacity=
      batch-write-item @ request-items= return-consumed-capacity= return-item-collection-metrics=
      cancel-bulk-operation @ bulk-operation-arn=
      create-backup @ table-name= backup-name=
      create-global-table @ global-table-name= replication-group*
      create-table @ attribute-definitions* table-name= key-schema* local-secondary-indexes* global-secondary-indexes* billing-mode= provisioned-throughput= stream-specification= sse-specification= tags* table-class= deletion-protection-enabled! warm-throughput= resource-policy= on-demand-throughput= global-table-source-arn= global-table-settings-replication-mode= vector-indexes*
      delete-backup @ backup-arn=
      delete-item @ table-name= key= expected= conditional-operator= return-values= return-consumed-capacity= return-item-collection-metrics= condition-expression= expression-attribute-names= expression-attribute-values= return-values-on-condition-check-failure=
      delete-resource-policy @ resource-arn= expected-revision-id=
      delete-table @ table-name=
      describe-backup @ backup-arn=
      describe-bulk-operation @ bulk-operation-arn=
      describe-continuous-backups @ table-name=
      describe-contributor-insights @ table-name= index-name=
      describe-endpoints @
      describe-export @ export-arn=
      describe-global-table @ global-table-name=
      describe-global-table-settings @ global-table-name=
      describe-import @ import-arn=
      describe-kinesis-streaming-destination @ table-name=
      describe-limits @
      describe-table @ table-name=
      describe-table-replica-auto-scaling @ table-name=
      describe-time-to-live @ table-name=
      disable-kinesis-streaming-destination @ table-name= stream-arn= enable-kinesis-streaming-configuration=
      enable-kinesis-streaming-destination @ table-name= stream-arn= enable-kinesis-streaming-configuration=
      execute-statement @ statement= parameters* consistent-read! next-token= return-consumed-capacity= limit= return-values-on-condition-check-failure=
      execute-transaction @ transact-statements* client-request-token= return-consumed-capacity=
      export-table-to-point-in-time @ table-arn= export-time= client-token= s3-bucket= s3-bucket-owner= s3-prefix= s3-sse-algorithm= s3-sse-kms-key-id= export-format= export-type= incremental-export-specification= filter-specification=
      get-item @ table-name= key= attributes-to-get* consistent-read! return-consumed-capacity= projection-expression= expression-attribute-names=
      get-resource-policy @ resource-arn=
      import-table @ client-token= s3-bucket-source= input-format= input-format-options= input-compression-type= table-creation-parameters=
      list-backups @ table-name= time-range-lower-bound= time-range-upper-bound= backup-type= starting-token= page-size= max-items=
      list-bulk-operations @ starting-token= page-size= max-items=
      list-contributor-insights @ table-name= next-token= max-results=
      list-exports @ table-arn= max-results= next-token=
      list-global-tables @ exclusive-start-global-table-name= limit= region-name=
      list-imports @ table-arn= page-size= next-token=
      list-tables @ starting-token= page-size= max-items=
      list-tags-of-resource @ resource-arn= starting-token= max-items=
      put-item @ table-name= item= expected= return-values= return-consumed-capacity= return-item-collection-metrics= conditional-operator= condition-expression= expression-attribute-names= expression-attribute-values= return-values-on-condition-check-failure=
      put-resource-policy @ resource-arn= policy= expected-revision-id= confirm-remove-self-resource-access!
      query @ table-name= index-name= select= attributes-to-get* consistent-read! key-conditions= query-filter= conditional-operator= scan-index-forward! return-consumed-capacity= projection-expression= filter-expression= key-condition-expression= expression-attribute-names= expression-attribute-values= starting-token= page-size= max-items=
      restore-table-from-backup @ target-table-name= backup-arn= billing-mode-override= global-secondary-index-override* local-secondary-index-override* provisioned-throughput-override= on-demand-throughput-override= sse-specification-override= vector-index-override*
      restore-table-to-point-in-time @ source-table-arn= source-table-name= target-table-name= use-latest-restorable-time! restore-date-time= billing-mode-override= global-secondary-index-override* local-secondary-index-override* provisioned-throughput-override= on-demand-throughput-override= sse-specification-override= vector-index-override*
      scan @ table-name= index-name= attributes-to-get* select= scan-filter= conditional-operator= return-consumed-capacity= total-segments= segment= projection-expression= filter-expression= expression-attribute-names= expression-attribute-values= consistent-read! starting-token= page-size= max-items=
      search-vectors @ table-name= index-name= return-consumed-capacity= expression-attribute-names= expression-attribute-values= projection-expression= search-vector* search-condition-expression= top-k=
      start-bulk-put-items @ client-token= input-s3-configuration= output-s3-configuration= table-name= max-write-request-units= performance-tier=
      tag-resource @ resource-arn= tags*
      transact-get-items @ transact-items* return-consumed-capacity=
      transact-write-items @ transact-items* return-consumed-capacity= return-item-collection-metrics= client-request-token=
      untag-resource @ resource-arn= tag-keys*
      update-continuous-backups @ table-name= point-in-time-recovery-specification=
      update-contributor-insights @ table-name= index-name= contributor-insights-action= contributor-insights-mode=
      update-global-table @ global-table-name= replica-updates*
      update-global-table-settings @ global-table-name= global-table-billing-mode= global-table-provisioned-write-capacity-units= global-table-provisioned-write-capacity-auto-scaling-settings-update= global-table-global-secondary-index-settings-update* replica-settings-update*
      update-item @ table-name= key= attribute-updates= expected= conditional-operator= return-values= return-consumed-capacity= return-item-collection-metrics= update-expression= condition-expression= expression-attribute-names= expression-attribute-values= return-values-on-condition-check-failure=
      update-kinesis-streaming-destination @ table-name= stream-arn= update-kinesis-streaming-configuration=
      update-table @ attribute-definitions* table-name= billing-mode= provisioned-throughput= global-secondary-index-updates* stream-specification= sse-specification= replica-updates* table-class= deletion-protection-enabled! multi-region-consistency= global-table-witness-updates* on-demand-throughput= warm-throughput= global-table-settings-replication-mode= disassociation-protection-enabled! vector-index-updates*
      update-table-replica-auto-scaling @ global-secondary-index-updates* table-name= provisioned-write-capacity-auto-scaling-update= replica-updates*
      update-time-to-live @ table-name= time-to-live-specification=
    elasticache
      add-tags-to-resource @ resource-name= tags*
      authorize-cache-security-group-ingress @ cache-security-group-name= ec2-security-group-name= ec2-security-group-owner-id=
      batch-apply-update-action @ replication-group-ids* cache-cluster-ids* service-update-name=
      batch-stop-update-action @ replication-group-ids* cache-cluster-ids* service-update-name=
      complete-migration @ replication-group-id= serverless-cache-name= force!
      copy-serverless-cache-snapshot @ source-serverless-cache-snapshot-name= target-serverless-cache-snapshot-name= kms-key-id= tags*
      copy-snapshot @ source-snapshot-name= target-snapshot-name= target-bucket= kms-key-id= tags*
      create-cache-cluster @ cache-cluster-id= replication-group-id= az-mode= preferred-availability-zone= preferred-availability-zones* num-cache-nodes= cache-node-type= engine= engine-version= cache-parameter-group-name= cache-subnet-group-name= cache-security-group-names* security-group-ids* tags* snapshot-arns* snapshot-name= preferred-maintenance-window= port= notification-topic-arn= auto-minor-version-upgrade! snapshot-retention-limit= snapshot-window= auth-token= outpost-mode= preferred-outpost-arn= preferred-outpost-arns* log-delivery-configurations* transit-encryption-enabled! network-type= ip-discovery=
      create-cache-parameter-group @ cache-parameter-group-name= cache-parameter-group-family= description= tags*
      create-cache-security-group @ cache-security-group-name= description= tags*
      create-cache-subnet-group @ cache-subnet-group-name= cache-subnet-group-description= subnet-ids* tags*
      create-global-replication-group @ global-replication-group-id-suffix= global-replication-group-description= primary-replication-group-id= tags*
      create-replication-group @ replication-group-id= replication-group-description= global-replication-group-id= primary-cluster-id= automatic-failover-enabled! multi-az-enabled! num-cache-clusters= preferred-cache-cluster-azs* num-node-groups= replicas-per-node-group= node-group-configuration* cache-node-type= engine= engine-version= cache-parameter-group-name= cache-subnet-group-name= cache-security-group-names* security-group-ids* tags* snapshot-arns* snapshot-name= preferred-maintenance-window= port= notification-topic-arn= auto-minor-version-upgrade! snapshot-retention-limit= snapshot-window= auth-token= transit-encryption-enabled! at-rest-encryption-enabled! kms-key-id= user-group-ids* log-delivery-configurations* data-tiering-enabled! network-type= ip-discovery= transit-encryption-mode= cluster-mode= serverless-cache-snapshot-name= durability=
      create-serverless-cache @ serverless-cache-name= description= engine= major-engine-version= cache-usage-limits= kms-key-id= security-group-ids* snapshot-arns-to-restore* tags* user-group-id= subnet-ids* snapshot-retention-limit= daily-snapshot-time= network-type= connection-type= integrations*
      create-serverless-cache-snapshot @ serverless-cache-snapshot-name= serverless-cache-name= kms-key-id= tags*
      create-snapshot @ replication-group-id= cache-cluster-id= snapshot-name= kms-key-id= tags*
      create-user @ user-id= user-name= engine= passwords* access-string= no-password-required! tags* authentication-mode=
      create-user-group @ user-group-id= engine= user-ids* tags*
      decrease-node-groups-in-global-replication-group @ global-replication-group-id= node-group-count= global-node-groups-to-remove* global-node-groups-to-retain* apply-immediately!
      decrease-replica-count @ replication-group-id= new-replica-count= replica-configuration* replicas-to-remove* apply-immediately!
      delete-cache-cluster @ cache-cluster-id= final-snapshot-identifier=
      delete-cache-parameter-group @ cache-parameter-group-name=
      delete-cache-security-group @ cache-security-group-name=
      delete-cache-subnet-group @ cache-subnet-group-name=
      delete-global-replication-group @ global-replication-group-id= retain-primary-replication-group!
      delete-replication-group @ replication-group-id= retain-primary-cluster! final-snapshot-identifier=
      delete-serverless-cache @ serverless-cache-name= final-snapshot-name=
      delete-serverless-cache-snapshot @ serverless-cache-snapshot-name=
      delete-snapshot @ snapshot-name=
      delete-user @ user-id=
      delete-user-group @ user-group-id=
      describe-cache-clusters @ cache-cluster-id= show-cache-node-info! show-cache-clusters-not-in-replication-groups! starting-token= page-size= max-items=
      describe-cache-engine-versions @ engine= engine-version= cache-parameter-group-family= default-only! starting-token= page-size= max-items=
      describe-cache-parameter-groups @ cache-parameter-group-name= starting-token= page-size= max-items=
      describe-cache-parameters @ cache-parameter-group-name= source= starting-token= page-size= max-items=
      describe-cache-security-groups @ cache-security-group-name= starting-token= page-size= max-items=
      describe-cache-subnet-groups @ cache-subnet-group-name= starting-token= page-size= max-items=
      describe-engine-default-parameters @ cache-parameter-group-family= starting-token= page-size= max-items=
      describe-events @ source-identifier= source-type= start-time= end-time= duration= starting-token= page-size= max-items=
      describe-global-replication-groups @ global-replication-group-id= show-member-info! starting-token= page-size= max-items=
      describe-replication-groups @ replication-group-id= starting-token= page-size= max-items=
      describe-reserved-cache-nodes @ reserved-cache-node-id= reserved-cache-nodes-offering-id= cache-node-type= duration= product-description= offering-type= starting-token= page-size= max-items=
      describe-reserved-cache-nodes-offerings @ reserved-cache-nodes-offering-id= cache-node-type= duration= product-description= offering-type= starting-token= page-size= max-items=
      describe-serverless-cache-snapshots @ serverless-cache-name= serverless-cache-snapshot-name= snapshot-type= starting-token= page-size= max-items=
      describe-serverless-caches @ serverless-cache-name= starting-token= page-size= max-items=
      describe-service-updates @ service-update-name= service-update-status* starting-token= page-size= max-items=
      describe-snapshots @ replication-group-id= cache-cluster-id= snapshot-name= snapshot-source= show-node-group-config! starting-token= page-size= max-items=
      describe-update-actions @ service-update-name= replication-group-ids* cache-cluster-ids* engine= service-update-status* service-update-time-range= update-action-status* show-node-level-update-status! starting-token= page-size= max-items=
      describe-user-groups @ user-group-id= starting-token= page-size= max-items=
      describe-users @ engine= user-id= filters* starting-token= page-size= max-items=
      disassociate-global-replication-group @ global-replication-group-id= replication-group-id= replication-group-region=
      export-serverless-cache-snapshot @ serverless-cache-snapshot-name= s3-bucket-name=
      failover-global-replication-group @ global-replication-group-id= primary-region= primary-replication-group-id=
      increase-node-groups-in-global-replication-group @ global-replication-group-id= node-group-count= regional-configurations* apply-immediately!
      increase-replica-count @ replication-group-id= new-replica-count= replica-configuration* apply-immediately!
      list-allowed-node-type-modifications @ cache-cluster-id= replication-group-id=
      list-tags-for-resource @ resource-name=
      modify-cache-cluster @ cache-cluster-id= num-cache-nodes= cache-node-ids-to-remove* az-mode= new-availability-zones* cache-security-group-names* security-group-ids* preferred-maintenance-window= notification-topic-arn= cache-parameter-group-name= notification-topic-status= apply-immediately! engine= engine-version= auto-minor-version-upgrade! snapshot-retention-limit= snapshot-window= cache-node-type= auth-token= auth-token-update-strategy= log-delivery-configurations* ip-discovery= scale-config=
      modify-cache-parameter-group @ cache-parameter-group-name= parameter-name-values*
      modify-cache-subnet-group @ cache-subnet-group-name= cache-subnet-group-description= subnet-ids*
      modify-global-replication-group @ global-replication-group-id= apply-immediately! cache-node-type= engine= engine-version= cache-parameter-group-name= global-replication-group-description= automatic-failover-enabled!
      modify-replication-group @ replication-group-id= replication-group-description= primary-cluster-id= snapshotting-cluster-id= automatic-failover-enabled! multi-az-enabled! node-group-id= cache-security-group-names* security-group-ids* preferred-maintenance-window= notification-topic-arn= cache-parameter-group-name= notification-topic-status= apply-immediately! engine= engine-version= auto-minor-version-upgrade! snapshot-retention-limit= snapshot-window= cache-node-type= auth-token= auth-token-update-strategy= user-group-ids-to-add* user-group-ids-to-remove* remove-user-groups! log-delivery-configurations* ip-discovery= transit-encryption-enabled! transit-encryption-mode= cluster-mode= durability=
      modify-replication-group-shard-configuration @ replication-group-id= node-group-count= apply-immediately! resharding-configuration* node-groups-to-remove* node-groups-to-retain*
      modify-serverless-cache @ serverless-cache-name= description= cache-usage-limits= remove-user-group! user-group-id= security-group-ids* snapshot-retention-limit= daily-snapshot-time= engine= major-engine-version=
      modify-user @ user-id= access-string= append-access-string= passwords* no-password-required! authentication-mode= engine=
      modify-user-group @ user-group-id= user-ids-to-add* user-ids-to-remove* engine=
      prepare-migration @ serverless-cache-name= customer-node-endpoint-list* source-authentication-configuration= source-tls-configuration=
      purchase-reserved-cache-nodes-offering @ reserved-cache-nodes-offering-id= reserved-cache-node-id= cache-node-count= tags*
      rebalance-slots-in-global-replication-group @ global-replication-group-id= apply-immediately!
      reboot-cache-cluster @ cache-cluster-id= cache-node-ids-to-reboot*
      remove-tags-from-resource @ resource-name= tag-keys*
      reset-cache-parameter-group @ cache-parameter-group-name= reset-all-parameters! parameter-name-values*
      revoke-cache-security-group-ingress @ cache-security-group-name= ec2-security-group-name= ec2-security-group-owner-id=
      start-migration @ serverless-cache-name= replication-group-id= customer-node-endpoint-list* auto-cutover! clear-target-cache-data!
      stop-migration @ serverless-cache-name=
      test-failover @ replication-group-id= node-group-id=
      test-migration @ replication-group-id= customer-node-endpoint-list*
    elbv2
      add-listener-certificates @ listener-arn= certificates*
      add-tags @ resource-arns* tags*
      add-trust-store-revocations @ trust-store-arn= revocation-contents*
      create-listener @ load-balancer-arn= protocol= port= ssl-policy= certificates* default-actions* alpn-policy* tags* mutual-authentication=
      create-load-balancer @ name= subnets* subnet-mappings* security-groups* scheme= tags* type= ip-address-type= customer-owned-ipv4-pool= enable-prefix-for-ipv6-source-nat= ipam-pools=
      create-rule @ listener-arn= conditions* priority= actions* tags* transforms*
      create-target-group @ name= protocol= protocol-version= port= vpc-id= health-check-protocol= health-check-port= health-check-enabled! health-check-path= health-check-interval-seconds= health-check-timeout-seconds= healthy-threshold-count= unhealthy-threshold-count= matcher= target-type= tags* ip-address-type= target-control-port= quic-cid-encryption-enabled!
      create-trust-store @ name= ca-certificates-bundle-s3-bucket= ca-certificates-bundle-s3-key= ca-certificates-bundle-s3-object-version= tags*
      delete-listener @ listener-arn=
      delete-load-balancer @ load-balancer-arn=
      delete-rule @ rule-arn=
      delete-shared-trust-store-association @ trust-store-arn= resource-arn=
      delete-target-group @ target-group-arn=
      delete-trust-store @ trust-store-arn=
      deregister-targets @ target-group-arn= targets*
      describe-account-limits @ page-size= starting-token= max-items=
      describe-capacity-reservation @ load-balancer-arn=
      describe-listener-attributes @ listener-arn=
      describe-listener-certificates @ listener-arn= page-size= starting-token= max-items=
      describe-listeners @ load-balancer-arn= listener-arns* page-size= starting-token= max-items=
      describe-load-balancer-attributes @ load-balancer-arn=
      describe-load-balancers @ load-balancer-arns* names* page-size= starting-token= max-items=
      describe-rules @ listener-arn= rule-arns* page-size= starting-token= max-items=
      describe-ssl-policies @ names* page-size= load-balancer-type= starting-token= max-items=
      describe-tags @ resource-arns*
      describe-target-group-attributes @ target-group-arn=
      describe-target-groups @ load-balancer-arn= target-group-arns* names* page-size= starting-token= max-items=
      describe-target-health @ target-group-arn= targets* include*
      describe-trust-store-associations @ trust-store-arn= page-size= starting-token= max-items=
      describe-trust-store-revocations @ trust-store-arn= revocation-ids* page-size= starting-token= max-items=
      describe-trust-stores @ trust-store-arns* names* page-size= starting-token= max-items=
      get-resource-policy @ resource-arn=
      get-trust-store-ca-certificates-bundle @ trust-store-arn=
      get-trust-store-revocation-content @ trust-store-arn= revocation-id=
      modify-capacity-reservation @ load-balancer-arn= minimum-load-balancer-capacity= reset-capacity-reservation!
      modify-ip-pools @ load-balancer-arn= ipam-pools= remove-ipam-pools*
      modify-listener @ listener-arn= port= protocol= ssl-policy= certificates* default-actions* alpn-policy* mutual-authentication=
      modify-listener-attributes @ listener-arn= attributes*
      modify-load-balancer-attributes @ load-balancer-arn= attributes*
      modify-rule @ rule-arn= conditions* actions* transforms* reset-transforms!
      modify-target-group @ target-group-arn= health-check-protocol= health-check-port= health-check-path= health-check-enabled! health-check-interval-seconds= health-check-timeout-seconds= healthy-threshold-count= unhealthy-threshold-count= matcher=
      modify-target-group-attributes @ target-group-arn= attributes*
      modify-trust-store @ trust-store-arn= ca-certificates-bundle-s3-bucket= ca-certificates-bundle-s3-key= ca-certificates-bundle-s3-object-version=
      register-targets @ target-group-arn= targets*
      remove-listener-certificates @ listener-arn= certificates*
      remove-tags @ resource-arns* tag-keys*
      remove-trust-store-revocations @ trust-store-arn= revocation-ids*
      set-ip-address-type @ load-balancer-arn= ip-address-type=
      set-rule-priorities @ rule-priorities*
      set-security-groups @ load-balancer-arn= security-groups* enforce-security-group-inbound-rules-on-private-link-traffic=
      set-subnets @ load-balancer-arn= subnets* subnet-mappings* ip-address-type= enable-prefix-for-ipv6-source-nat=
    lambda
      add-layer-version-permission @ layer-name= version-number= statement-id= action= principal= organization-id= revision-id=
      add-permission @ function-name= statement-id= action= principal= source-arn= function-url-auth-type= invoked-via-function-url! source-account= event-source-token= qualifier= revision-id= principal-org-id=
      cancel-durable-execution-job @ function-name= job-id=
      checkpoint-durable-execution @ durable-execution-arn= checkpoint-token= updates* client-token=
      create-alias @ function-name= name= function-version= description= routing-config=
      create-capacity-provider @ capacity-provider-name= vpc-config= permissions-config= instance-requirements= capacity-provider-scaling-config= kms-key-arn= tags= propagate-tags= telemetry-config=
      create-code-signing-config @ description= allowed-publishers= code-signing-policies= tags=
      create-event-source-mapping @ event-source-arn= function-name= enabled! batch-size= filter-criteria= kms-key-arn= metrics-config= logging-config= scaling-config= maximum-batching-window-in-seconds= parallelization-factor= starting-position= starting-position-timestamp= destination-config= maximum-record-age-in-seconds= bisect-batch-on-function-error! maximum-retry-attempts= tags= tumbling-window-in-seconds= topics* queues* source-access-configurations* self-managed-event-source= function-response-types* amazon-managed-kafka-event-source-config= self-managed-kafka-event-source-config= document-db-event-source-config= provisioned-poller-config=
      create-function @ function-name= runtime= role= handler= code= description= timeout= memory-size= publish! publish-to= vpc-config= package-type= dead-letter-config= environment= kms-key-arn= tracing-config= tags= layers* file-system-configs* code-signing-config-arn= image-config= architectures* ephemeral-storage= snap-start= logging-config= tenancy-config= capacity-provider-config= durable-config= runtime-config= accelerator-config= zip-file=
      create-function-url-config @ function-name= qualifier= auth-type= cors= invoke-mode=
      create-layer @ layer-name= description= tags=
      delete-alias @ function-name= name=
      delete-capacity-provider @ capacity-provider-name=
      delete-code-signing-config @ code-signing-config-arn=
      delete-durable-execution @ durable-execution-arn=
      delete-event-source-mapping @ uuid=
      delete-function @ function-name= qualifier=
      delete-function-code-signing-config @ function-name=
      delete-function-concurrency @ function-name=
      delete-function-event-invoke-config @ function-name= qualifier=
      delete-function-url-config @ function-name= qualifier=
      delete-layer @ layer-name=
      delete-layer-version @ layer-name= version-number=
      delete-provisioned-concurrency-config @ function-name= qualifier=
      delete-resource-policy @ resource-arn= revision-id=
      get-account-settings @
      get-alias @ function-name= name=
      get-capacity-provider @ capacity-provider-name=
      get-code-signing-config @ code-signing-config-arn=
      get-durable-execution @ durable-execution-arn= include-execution-data!
      get-durable-execution-history @ durable-execution-arn= include-execution-data! max-items= reverse-order! starting-token= page-size=
      get-durable-execution-job @ function-name= job-id=
      get-durable-execution-state @ durable-execution-arn= checkpoint-token= max-items= starting-token= page-size=
      get-event-source-mapping @ uuid=
      get-function @ function-name= qualifier=
      get-function-code-signing-config @ function-name=
      get-function-concurrency @ function-name=
      get-function-configuration @ function-name= qualifier=
      get-function-event-invoke-config @ function-name= qualifier=
      get-function-recursion-config @ function-name=
      get-function-scaling-config @ function-name= qualifier=
      get-function-url-config @ function-name= qualifier=
      get-layer @ layer-name=
      get-layer-version @ layer-name= version-number=
      get-layer-version-by-arn @ arn=
      get-layer-version-policy @ layer-name= version-number=
      get-policy @ function-name= qualifier=
      get-provisioned-concurrency-config @ function-name= qualifier=
      get-resource-policy @ resource-arn=
      get-runtime-management-config @ function-name= qualifier=
      invoke function-name= invocation-type= log-type= client-context= durable-execution-name= payload= qualifier= tenant-id=
      invoke-async @ function-name= invoke-args=
      list-aliases @ function-name= function-version= max-items= starting-token= page-size=
      list-capacity-providers @ state= max-items= starting-token= page-size=
      list-code-signing-configs @ max-items= starting-token= page-size=
      list-durable-execution-jobs @ function-name= qualifier= job-statuses* job-type= dry-run! max-items= starting-token= page-size=
      list-durable-executions-by-function @ function-name= qualifier= durable-execution-name= statuses* started-after= started-before= reverse-order! max-items= starting-token= page-size=
      list-event-source-mappings @ event-source-arn= function-name= max-items= starting-token= page-size=
      list-function-event-invoke-configs @ function-name= max-items= starting-token= page-size=
      list-function-url-configs @ function-name= max-items= starting-token= page-size=
      list-function-versions-by-capacity-provider @ capacity-provider-name= max-items= starting-token= page-size=
      list-functions @ master-region= function-version= max-items= starting-token= page-size=
      list-functions-by-code-signing-config @ code-signing-config-arn= max-items= starting-token= page-size=
      list-layer-versions @ compatible-architecture= compatible-runtime= layer-name= max-items= starting-token= page-size=
      list-layers @ compatible-architecture= compatible-runtime= max-items= states* starting-token= page-size=
      list-provisioned-concurrency-configs @ function-name= max-items= starting-token= page-size=
      list-tags @ resource=
      list-versions-by-function @ function-name= max-items= starting-token= page-size=
      pause-durable-execution @ durable-execution-arn= client-token= reason= execution-timeout-paused!
      publish-layer-version @ layer-name= description= content= compatible-architectures* compatible-runtimes* license-info= zip-file=
      publish-version @ function-name= code-sha256= description= revision-id= publish-to=
      put-function-code-signing-config @ code-signing-config-arn= function-name=
      put-function-concurrency @ function-name= reserved-concurrent-executions=
      put-function-event-invoke-config @ function-name= qualifier= maximum-retry-attempts= maximum-event-age-in-seconds= destination-config=
      put-function-recursion-config @ function-name= recursive-loop=
      put-function-scaling-config @ function-name= qualifier= function-scaling-config=
      put-provisioned-concurrency-config @ function-name= qualifier= provisioned-concurrent-executions=
      put-resource-policy @ resource-arn= policy= revision-id=
      put-runtime-management-config @ function-name= qualifier= update-runtime-on= runtime-version-arn=
      remove-layer-version-permission @ layer-name= version-number= statement-id= revision-id=
      remove-permission @ function-name= statement-id= qualifier= revision-id=
      resume-durable-execution @ durable-execution-arn= client-token= reason=
      send-durable-execution-callback-failure @ callback-id= error=
      send-durable-execution-callback-heartbeat @ callback-id=
      send-durable-execution-callback-success @ callback-id= result=
      stop-durable-execution @ durable-execution-arn= error=
      stop-durable-executions-by-function @ function-name= execution-statuses* qualifier= started-before= stop-reason= dry-run!
      tag-resource @ resource= tags=
      untag-resource @ resource= tag-keys*
      update-alias @ function-name= name= function-version= description= routing-config= revision-id=
      update-capacity-provider @ capacity-provider-name= capacity-provider-scaling-config= propagate-tags= telemetry-config=
      update-code-signing-config @ code-signing-config-arn= description= allowed-publishers= code-signing-policies=
      update-event-source-mapping @ uuid= function-name= enabled! batch-size= filter-criteria= kms-key-arn= metrics-config= logging-config= scaling-config= maximum-batching-window-in-seconds= parallelization-factor= destination-config= maximum-record-age-in-seconds= bisect-batch-on-function-error! maximum-retry-attempts= tumbling-window-in-seconds= source-access-configurations* function-response-types* amazon-managed-kafka-event-source-config= self-managed-kafka-event-source-config= document-db-event-source-config= provisioned-poller-config=
      update-function-code @ function-name= zip-file= s3-bucket= s3-key= s3-object-version= s3-object-storage-mode= image-uri= architectures* publish! publish-to= dry-run! revision-id= source-kms-key-arn=
      update-function-configuration @ function-name= role= handler= description= timeout= memory-size= vpc-config= environment= runtime= dead-letter-config= kms-key-arn= tracing-config= revision-id= layers* file-system-configs* image-config= ephemeral-storage= snap-start= logging-config= capacity-provider-config= durable-config= runtime-config= accelerator-config=
      update-function-event-invoke-config @ function-name= qualifier= maximum-retry-attempts= maximum-event-age-in-seconds= destination-config=
      update-function-url-config @ function-name= qualifier= auth-type= cors= invoke-mode=
      update-layer @ layer-name= description=
    iam
      accept-delegation-request @ delegation-request-id=
      acquire-role @ template-arn= template-minor-version= replacement-values=
      add-client-id-to-open-id-connect-provider @ open-id-connect-provider-arn= client-id=
      add-role-to-instance-profile @ instance-profile-name= role-name=
      add-user-to-group @ group-name= user-name=
      associate-delegation-request @ delegation-request-id=
      attach-group-policy @ group-name= policy-arn=
      attach-role-policy @ role-name= policy-arn=
      attach-user-policy @ user-name= policy-arn=
      change-password @ old-password= new-password=
      create-access-key @ user-name=
      create-account-alias @ account-alias=
      create-delegation-request @ owner-account-id= description= permissions= request-message= requestor-workflow-id= redirect-url= notification-channel= session-duration= only-send-by-owner!
      create-group @ path= group-name=
      create-instance-profile @ instance-profile-name= path= tags*
      create-login-profile @ user-name= password= password-reset-required! max-signin-session-duration=
      create-open-id-connect-provider @ url= client-id-list* thumbprint-list* tags* context-provider= identity-center-instance-arn=
      create-policy @ policy-name= path= policy-document= description= tags*
      create-policy-version @ policy-arn= policy-document= set-as-default!
      create-role @ path= role-name= assume-role-policy-document= description= max-session-duration= max-signin-session-duration= permissions-boundary= tags*
      create-saml-provider @ saml-metadata-document= name= tags* assertion-encryption-mode= add-private-key= context-provider= identity-center-instance-arn=
      create-service-linked-role @ aws-service-name= description= custom-suffix=
      create-service-specific-credential @ user-name= service-name= credential-age-days=
      create-user @ path= user-name= permissions-boundary= tags*
      create-virtual-mfa-device path= virtual-mfa-device-name= tags* outfile= bootstrap-method=
      create-workload-identity-provider @ provider-name= description= scheme= workload-identity-domain= resource-scope= tags*
      create-workload-identity-provider-outbound-signer @ workload-identity-provider-arn= outbound-signer= signing-delay-in-hours=
      create-workload-identity-template @ name= description= resource-scope= workload-identity-provider-arn= path-prefix= path-pattern= attestation-policy= tags* template-definition=
      deactivate-mfa-device @ user-name= serial-number=
      delete-access-key @ user-name= access-key-id=
      delete-account-alias @ account-alias=
      delete-account-password-policy @
      delete-group @ group-name=
      delete-group-policy @ group-name= policy-name=
      delete-instance-profile @ instance-profile-name=
      delete-login-profile @ user-name=
      delete-open-id-connect-provider @ open-id-connect-provider-arn=
      delete-policy @ policy-arn=
      delete-policy-version @ policy-arn= version-id=
      delete-role @ role-name=
      delete-role-permissions-boundary @ role-name=
      delete-role-policy @ role-name= policy-name=
      delete-saml-provider @ saml-provider-arn=
      delete-server-certificate @ server-certificate-name=
      delete-service-linked-role @ role-name=
      delete-service-specific-credential @ user-name= service-specific-credential-id=
      delete-signing-certificate @ user-name= certificate-id=
      delete-ssh-public-key @ user-name= ssh-public-key-id=
      delete-user @ user-name=
      delete-user-permissions-boundary @ user-name=
      delete-user-policy @ user-name= policy-name=
      delete-virtual-mfa-device @ serial-number=
      delete-workload-identity-provider @ workload-identity-provider-arn=
      delete-workload-identity-provider-outbound-signer @ workload-identity-provider-arn= outbound-signer=
      delete-workload-identity-provider-resource-policy @ workload-identity-provider-arn=
      delete-workload-identity-template @ workload-identity-template-arn=
      delete-workload-identity-template-attestation-policy @ workload-identity-template-arn=
      detach-group-policy @ group-name= policy-arn=
      detach-role-policy @ role-name= policy-arn=
      detach-user-policy @ user-name= policy-arn=
      disable-organization-level-resources @
      disable-organizations-root-credentials-management @
      disable-organizations-root-sessions @
      disable-outbound-web-identity-federation @
      disable-workload-identity-provider-outbound-signer @ workload-identity-provider-arn= signer-type=
      enable-mfa-device @ user-name= serial-number= authentication-code1= authentication-code2=
      enable-organization-level-resources @
      enable-organizations-root-credentials-management @
      enable-organizations-root-sessions @
      enable-outbound-web-identity-federation @
      enable-workload-identity-provider-outbound-signer @ workload-identity-provider-arn= signer-type= signing-delay-in-hours=
      generate-credential-report @
      generate-organizations-access-report @ entity-path= organizations-policy-id=
      generate-service-last-accessed-details @ arn= granularity=
      get-access-key-last-used @ access-key-id=
      get-account-authorization-details @ filter* max-items= starting-token= page-size=
      get-account-password-policy @
      get-account-properties @
      get-account-summary @
      get-context-keys-for-custom-policy @ policy-input-list*
      get-context-keys-for-principal-policy @ policy-source-arn= policy-input-list*
      get-credential-report @
      get-delegation-request @ delegation-request-id= delegation-permission-check!
      get-group @ group-name= max-items= starting-token= page-size=
      get-group-policy @ group-name= policy-name=
      get-human-readable-summary @ entity-arn= locale=
      get-instance-profile @ instance-profile-name=
      get-login-profile @ user-name=
      get-mfa-device @ serial-number= user-name=
      get-open-id-connect-provider @ open-id-connect-provider-arn=
      get-organizations-access-report @ job-id= max-items= marker= sort-key=
      get-outbound-web-identity-federation-info @
      get-policy @ policy-arn=
      get-policy-version @ policy-arn= version-id=
      get-role @ role-name=
      get-role-policy @ role-name= policy-name=
      get-role-template-version @ template-arn= minor-version=
      get-saml-provider @ saml-provider-arn=
      get-server-certificate @ server-certificate-name=
      get-service-last-accessed-details @ job-id= max-items= marker=
      get-service-last-accessed-details-with-entities @ job-id= service-namespace= max-items= marker=
      get-service-linked-role-deletion-status @ deletion-task-id=
      get-ssh-public-key @ user-name= ssh-public-key-id= encoding=
      get-user @ user-name=
      get-user-policy @ user-name= policy-name=
      get-workload-identity-provider @ workload-identity-provider-arn=
      get-workload-identity-provider-deletion-status @ deletion-task-id=
      get-workload-identity-provider-resource-policy @ workload-identity-provider-arn=
      get-workload-identity-template @ workload-identity-template-arn=
      get-workload-identity-template-attestation-policy @ workload-identity-template-arn=
      list-access-keys @ user-name= max-items= starting-token= page-size=
      list-account-aliases @ max-items= starting-token= page-size=
      list-attached-group-policies @ group-name= path-prefix= max-items= starting-token= page-size=
      list-attached-role-policies @ role-name= path-prefix= max-items= starting-token= page-size=
      list-attached-user-policies @ user-name= path-prefix= max-items= starting-token= page-size=
      list-delegation-requests @ owner-id= marker= max-items=
      list-entities-for-policy @ policy-arn= entity-filter= path-prefix= policy-usage-filter= max-items= starting-token= page-size=
      list-group-policies @ group-name= max-items= starting-token= page-size=
      list-groups @ path-prefix= max-items= starting-token= page-size=
      list-groups-for-user @ user-name= max-items= starting-token= page-size=
      list-instance-profile-tags @ instance-profile-name= max-items= starting-token= page-size=
      list-instance-profiles @ path-prefix= max-items= starting-token= page-size=
      list-instance-profiles-for-role @ role-name= max-items= starting-token= page-size=
      list-mfa-device-tags @ serial-number= max-items= starting-token= page-size=
      list-mfa-devices @ user-name= max-items= starting-token= page-size=
      list-open-id-connect-provider-tags @ open-id-connect-provider-arn= max-items= starting-token= page-size=
      list-open-id-connect-providers @
      list-organizations-features @
      list-policies @ scope= only-attached! path-prefix= policy-usage-filter= max-items= starting-token= page-size=
      list-policies-granting-service-access @ marker= arn= service-namespaces*
      list-policy-tags @ policy-arn= max-items= starting-token= page-size=
      list-policy-versions @ policy-arn= max-items= starting-token= page-size=
      list-role-policies @ role-name= max-items= starting-token= page-size=
      list-role-tags @ role-name= max-items= starting-token= page-size=
      list-roles @ path-prefix= max-items= starting-token= page-size=
      list-saml-provider-tags @ saml-provider-arn= max-items= starting-token= page-size=
      list-saml-providers @
      list-server-certificate-tags @ server-certificate-name= max-items= starting-token= page-size=
      list-server-certificates @ path-prefix= max-items= starting-token= page-size=
      list-service-specific-credentials @ user-name= service-name= all-users! marker= max-items=
      list-signing-certificates @ user-name= max-items= starting-token= page-size=
      list-ssh-public-keys @ user-name= max-items= starting-token= page-size=
      list-user-policies @ user-name= max-items= starting-token= page-size=
      list-user-tags @ user-name= max-items= starting-token= page-size=
      list-users @ path-prefix= max-items= starting-token= page-size=
      list-virtual-mfa-devices @ assignment-status= max-items= starting-token= page-size=
      list-workload-identity-provider-outbound-signers @ workload-identity-provider-arn= max-items= starting-token= page-size=
      list-workload-identity-provider-tags @ workload-identity-provider-arn= max-items= starting-token= page-size=
      list-workload-identity-providers @ resource-scope= max-items= starting-token= page-size=
      list-workload-identity-template-tags @ workload-identity-template-arn= max-items= starting-token= page-size=
      list-workload-identity-templates @ workload-identity-provider-arn= resource-scope= max-items= filter= starting-token= page-size=
      put-account-properties @ properties=
      put-group-policy @ group-name= policy-name= policy-document=
      put-role-permissions-boundary @ role-name= permissions-boundary=
      put-role-policy @ role-name= policy-name= policy-document=
      put-user-permissions-boundary @ user-name= permissions-boundary=
      put-user-policy @ user-name= policy-name= policy-document=
      put-workload-identity-provider-resource-policy @ workload-identity-provider-arn= policy-document=
      put-workload-identity-template-attestation-policy @ workload-identity-template-arn= attestation-policy=
      reject-delegation-request @ delegation-request-id= notes=
      remove-client-id-from-open-id-connect-provider @ open-id-connect-provider-arn= client-id=
      remove-role-from-instance-profile @ instance-profile-name= role-name=
      remove-user-from-group @ group-name= user-name=
      reset-service-specific-credential @ user-name= service-specific-credential-id=
      resync-mfa-device @ user-name= serial-number= authentication-code1= authentication-code2=
      send-delegation-token @ delegation-request-id=
      set-default-policy-version @ policy-arn= version-id=
      set-security-token-service-preferences @ global-endpoint-token-version=
      simulate-custom-policy @ policy-input-list* permissions-boundary-policy-input-list* ordered-organization-policy-input-list* action-names* resource-arns* resource-policy= resource-owner= caller-arn= context-entries* resource-handling-option= max-items= starting-token= page-size=
      simulate-principal-policy @ policy-source-arn= policy-input-list* permissions-boundary-policy-input-list* policy-exclusion-list* action-names* resource-arns* resource-policy= resource-owner= caller-arn= context-entries* resource-handling-option= max-items= starting-token= page-size=
      tag-instance-profile @ instance-profile-name= tags*
      tag-mfa-device @ serial-number= tags*
      tag-open-id-connect-provider @ open-id-connect-provider-arn= tags*
      tag-policy @ policy-arn= tags*
      tag-role @ role-name= tags*
      tag-saml-provider @ saml-provider-arn= tags*
      tag-server-certificate @ server-certificate-name= tags*
      tag-user @ user-name= tags*
      tag-workload-identity-provider @ workload-identity-provider-arn= tags*
      tag-workload-identity-template @ workload-identity-template-arn= tags*
      untag-instance-profile @ instance-profile-name= tag-keys*
      untag-mfa-device @ serial-number= tag-keys*
      untag-open-id-connect-provider @ open-id-connect-provider-arn= tag-keys*
      untag-policy @ policy-arn= tag-keys*
      untag-role @ role-name= tag-keys*
      untag-saml-provider @ saml-provider-arn= tag-keys*
      untag-server-certificate @ server-certificate-name= tag-keys*
      untag-user @ user-name= tag-keys*
      untag-workload-identity-provider @ workload-identity-provider-arn= tag-keys*
      untag-workload-identity-template @ workload-identity-template-arn= tag-keys*
      update-access-key @ user-name= access-key-id= status=
      update-account-password-policy @ minimum-password-length= require-symbols! require-numbers! require-uppercase-characters! require-lowercase-characters! allow-users-to-change-password! max-password-age= password-reuse-prevention= hard-expiry!
      update-assume-role-policy @ role-name= policy-document=
      update-delegation-request @ delegation-request-id= notes=
      update-group @ group-name= new-path= new-group-name=
      update-login-profile @ user-name= password= password-reset-required! max-signin-session-duration= reset-max-signin-session-duration!
      update-open-id-connect-provider @ open-id-connect-provider-arn= context-provider= identity-center-instance-arn= remove-context-provider! remove-identity-center-instance!
      update-open-id-connect-provider-thumbprint @ open-id-connect-provider-arn= thumbprint-list*
      update-role @ role-name= description= max-session-duration= max-signin-session-duration= reset-max-signin-session-duration!
      update-role-description @ role-name= description=
      update-saml-provider @ saml-metadata-document= saml-provider-arn= assertion-encryption-mode= add-private-key= remove-private-key= context-provider= identity-center-instance-arn= remove-context-provider! remove-identity-center-instance!
      update-server-certificate @ server-certificate-name= new-path= new-server-certificate-name=
      update-service-specific-credential @ user-name= service-specific-credential-id= status=
      update-signing-certificate @ user-name= certificate-id= status=
      update-ssh-public-key @ user-name= ssh-public-key-id= status=
      update-user @ user-name= new-path= new-user-name=
      update-workload-identity-provider-outbound-signer @ workload-identity-provider-arn= outbound-signer= signing-delay-in-hours=
      upload-server-certificate @ path= server-certificate-name= certificate-body= private-key= certificate-chain= tags*
      upload-signing-certificate @ user-name= certificate-body=
      upload-ssh-public-key @ user-name= ssh-public-key-body=
    sts
      assume-role @ role-arn= role-session-name= policy-arns* policy= duration-seconds= tags* transitive-tag-keys* external-id= serial-number= token-code= source-identity= provided-contexts* minimum-session-token-size=
      assume-role-with-saml @ role-arn= principal-arn= saml-assertion= policy-arns* policy= duration-seconds= minimum-session-token-size=
      assume-role-with-web-identity @ role-arn= role-session-name= web-identity-token= provider-id= policy-arns* policy= duration-seconds= minimum-session-token-size=
      assume-root @ target-principal= task-policy-arn= duration-seconds= minimum-session-token-size=
      decode-authorization-message @ encoded-message=
      get-access-key-info @ access-key-id=
      get-caller-identity @
      get-certificate @ certificate-signing-request= max-duration-seconds=
      get-delegated-access-token @ trade-in-token=
      get-federation-token @ name= policy= policy-arns* duration-seconds= tags* minimum-session-token-size=
      get-scoped-credentials @ policy= duration-seconds= minimum-session-token-size= scoped-session-description=
      get-session-token @ duration-seconds= serial-number= token-code= minimum-session-token-size=
      get-trust-bundles @ provider-arn=
      get-web-identity-token @ audience* duration-seconds= signing-algorithm= scope= subject-mode= tags* token-type=
      issue-workload-identity-context @ workload-identity-template-arn= attestation-document= target-role-arn= duration-seconds= session-duration-seconds=
    secretsmanager
      associate-cross-account-replica @ secret-id= cross-account-replica-arn= replica-restriction= replication-role-arn=
      batch-get-secret-value @ secret-id-list* filters* max-results= next-token=
      cancel-rotate-secret @ secret-id=
      create-secret @ name= client-request-token= description= kms-key-id= secret-binary= secret-string= tags* add-replica-regions* force-overwrite-replica-secret! type= cross-account-primary-arn=
      delete-resource-policy @ secret-id= policy-name=
      delete-secret @ secret-id= recovery-window-in-days= force-delete-without-recovery!
      describe-secret @ secret-id=
      disassociate-cross-account-replica @ secret-id= cross-account-replica-arn=
      get-random-password @ password-length= exclude-characters= exclude-numbers! exclude-punctuation! exclude-uppercase! exclude-lowercase! include-space! require-each-included-type!
      get-resource-policy @ secret-id= policy-name=
      get-secret-value @ secret-id= version-id= version-stage=
      list-resource-policies @ secret-id= starting-token= page-size= max-items=
      list-secret-version-ids @ secret-id= max-results= next-token= include-deprecated!
      list-secrets @ include-planned-deletion! filters* sort-order= sort-by= starting-token= page-size= max-items=
      put-resource-policy @ secret-id= resource-policy= policy-name= block-public-policy!
      put-secret-value @ secret-id= client-request-token= secret-binary= secret-string= version-stages* rotation-token=
      remove-regions-from-replication @ secret-id= remove-replica-regions*
      replicate-secret-to-regions @ secret-id= add-replica-regions* force-overwrite-replica-secret!
      restore-secret @ secret-id=
      rotate-secret @ secret-id= client-request-token= rotation-lambda-arn= rotation-rules= external-secret-rotation-metadata* external-secret-rotation-role-arn= rotate-immediately!
      stop-replication-to-replica @ secret-id=
      tag-resource @ secret-id= tags*
      untag-resource @ secret-id= tag-keys*
      update-secret @ secret-id= client-request-token= description= kms-key-id= secret-binary= secret-string= type=
      update-secret-version-stage @ secret-id= version-stage= remove-from-version-id= move-to-version-id=
      validate-resource-policy @ secret-id= resource-policy=
    route53
      activate-key-signing-key @ hosted-zone-id= name=
      associate-vpc-with-hosted-zone @ hosted-zone-id= vpc= comment=
      change-cidr-collection @ id= collection-version= changes*
      change-resource-record-sets @ hosted-zone-id= change-batch=
      change-tags-for-resource @ resource-type= resource-id= add-tags* remove-tag-keys*
      create-cidr-collection @ name= caller-reference=
      create-health-check @ caller-reference= health-check-config=
      create-health-check-source @ caller-reference= health-check-source-config= tags*
      create-hosted-zone @ name= vpc= caller-reference= hosted-zone-config= delegation-set-id= enable-public-dns-fallback! change-guardrails*
      create-key-signing-key @ caller-reference= hosted-zone-id= key-management-service-arn= name= status=
      create-query-logging-config @ hosted-zone-id= cloud-watch-logs-log-group-arn=
      create-resource-record-set-protections @ hosted-zone-id= protections*
      create-reusable-delegation-set @ caller-reference= hosted-zone-id=
      create-traffic-policy @ name= document= comment=
      create-traffic-policy-instance @ hosted-zone-id= name= ttl= traffic-policy-id= traffic-policy-version=
      create-traffic-policy-version @ id= document= comment=
      create-vpc-association-authorization @ hosted-zone-id= vpc=
      deactivate-key-signing-key @ hosted-zone-id= name=
      delete-cidr-collection @ id=
      delete-health-check @ health-check-id=
      delete-health-check-source @ health-check-source-id=
      delete-hosted-zone @ id=
      delete-key-signing-key @ hosted-zone-id= name=
      delete-query-logging-config @ id=
      delete-resource-record-set-protections @ hosted-zone-id= protections*
      delete-reusable-delegation-set @ id=
      delete-traffic-policy @ id= traffic-policy-version=
      delete-traffic-policy-instance @ id=
      delete-vpc-association-authorization @ hosted-zone-id= vpc=
      disable-hosted-zone-dnssec @ hosted-zone-id=
      disassociate-vpc-from-hosted-zone @ hosted-zone-id= vpc= comment=
      enable-hosted-zone-dnssec @ hosted-zone-id=
      get-account-limit @ type=
      get-change @ id=
      get-checker-ip-ranges @
      get-dnssec @ hosted-zone-id=
      get-geo-location @ continent-code= country-code= subdivision-code=
      get-health-check @ health-check-id=
      get-health-check-count @
      get-health-check-last-failure-reason @ health-check-id=
      get-health-check-source @ health-check-source-id=
      get-health-check-status @ health-check-id=
      get-hosted-zone @ id=
      get-hosted-zone-change-batch @ hosted-zone-id= change-id=
      get-hosted-zone-count @
      get-hosted-zone-limit @ type= hosted-zone-id=
      get-query-logging-config @ id=
      get-reusable-delegation-set @ id=
      get-reusable-delegation-set-limit @ type= delegation-set-id=
      get-traffic-policy @ id= traffic-policy-version=
      get-traffic-policy-instance @ id=
      get-traffic-policy-instance-count @
      list-cidr-blocks @ collection-id= location-name= starting-token= page-size= max-items=
      list-cidr-collections @ starting-token= page-size= max-items=
      list-cidr-locations @ collection-id= starting-token= page-size= max-items=
      list-geo-locations @ start-continent-code= start-country-code= start-subdivision-code= max-items=
      list-health-check-sources @ starting-token= page-size= max-items=
      list-health-checks @ max-items= starting-token= page-size=
      list-health-checks-by-source @ health-check-source-id= max-items= starting-token= page-size=
      list-hosted-zone-change-batches @ hosted-zone-id= submitted-after= submitted-before= start-after-change-id= sort-order= starting-token= page-size= max-items=
      list-hosted-zones @ max-items= delegation-set-id= hosted-zone-type= starting-token= page-size=
      list-hosted-zones-by-name @ dns-name= hosted-zone-id= max-items=
      list-hosted-zones-by-vpc @ vpc-id= vpc-region= max-items= starting-token= page-size=
      list-query-logging-configs @ hosted-zone-id= starting-token= page-size= max-items=
      list-resource-record-set-changes @ hosted-zone-id= record-name= record-type= submitted-after= submitted-before= sort-order= starting-token= page-size= max-items=
      list-resource-record-set-protections @ hosted-zone-id= start-record-name= start-record-type= starting-token= page-size= max-items=
      list-resource-record-sets @ hosted-zone-id= max-items= starting-token= page-size=
      list-reusable-delegation-sets @ marker= max-items=
      list-tags-for-resource @ resource-type= resource-id=
      list-tags-for-resources @ resource-type= resource-ids*
      list-traffic-policies @ traffic-policy-id-marker= max-items=
      list-traffic-policy-instances @ hosted-zone-id-marker= traffic-policy-instance-name-marker= traffic-policy-instance-type-marker= max-items=
      list-traffic-policy-instances-by-hosted-zone @ hosted-zone-id= traffic-policy-instance-name-marker= traffic-policy-instance-type-marker= max-items=
      list-traffic-policy-instances-by-policy @ traffic-policy-id= traffic-policy-version= hosted-zone-id-marker= traffic-policy-instance-name-marker= traffic-policy-instance-type-marker= max-items=
      list-traffic-policy-versions @ id= traffic-policy-version-marker= max-items=
      list-vpc-association-authorizations @ hosted-zone-id= max-results= starting-token= max-items=
      test-dns-answer @ hosted-zone-id= record-name= record-type= resolver-ip= edns0-client-subnet-ip= edns0-client-subnet-mask=
      update-health-check @ health-check-id= health-check-version= ip-address= port= resource-path= fully-qualified-domain-name= search-string= failure-threshold= inverted! disabled! health-threshold= child-health-checks* enable-sni! regions* alarm-identifier= insufficient-data-health-status= reset-elements* health-check-source-id=
      update-hosted-zone-comment @ id= comment=
      update-hosted-zone-features @ hosted-zone-id= enable-accelerated-recovery! enable-public-dns-fallback! change-guardrails* dry-run!
      update-hosted-zone-tier @ hosted-zone-id= hosted-zone-tier= dry-run!
      update-traffic-policy-comment @ id= comment= traffic-policy-version=
      update-traffic-policy-instance @ id= ttl= traffic-policy-id= traffic-policy-version=
    sns
      add-permission @ topic-arn= label= aws-account-id* action-name*
      check-if-phone-number-is-opted-out @ phone-number=
      confirm-subscription @ topic-arn= token= authenticate-on-unsubscribe=
      create-platform-application @ name= platform= attributes=
      create-platform-endpoint @ platform-application-arn= token= custom-user-data= attributes=
      create-sms-sandbox-phone-number @ phone-number= language-code=
      create-topic @ name= attributes= tags* data-protection-policy=
      delete-endpoint @ endpoint-arn=
      delete-platform-application @ platform-application-arn=
      delete-sms-sandbox-phone-number @ phone-number=
      delete-topic @ topic-arn=
      get-data-protection-policy @ resource-arn=
      get-endpoint-attributes @ endpoint-arn=
      get-platform-application-attributes @ platform-application-arn=
      get-sms-attributes @ attributes*
      get-sms-sandbox-account-status @
      get-subscription-attributes @ subscription-arn=
      get-topic-attributes @ topic-arn=
      list-endpoints-by-platform-application @ platform-application-arn= starting-token= max-items=
      list-origination-numbers @ starting-token= page-size= max-items=
      list-phone-numbers-opted-out @ starting-token= max-items=
      list-platform-applications @ starting-token= max-items=
      list-sms-sandbox-phone-numbers @ starting-token= page-size= max-items=
      list-subscriptions @ starting-token= max-items=
      list-subscriptions-by-topic @ topic-arn= starting-token= max-items=
      list-tags-for-resource @ resource-arn=
      list-topics @ starting-token= max-items=
      opt-in-phone-number @ phone-number=
      publish @ topic-arn= target-arn= phone-number= message= subject= message-structure= message-attributes= message-deduplication-id= message-group-id=
      publish-batch @ topic-arn= publish-batch-request-entries*
      put-data-protection-policy @ resource-arn= data-protection-policy=
      remove-permission @ topic-arn= label=
      set-endpoint-attributes @ endpoint-arn= attributes=
      set-platform-application-attributes @ platform-application-arn= attributes=
      set-sms-attributes @ attributes=
      set-subscription-attributes @ subscription-arn= attribute-name= attribute-value=
      set-topic-attributes @ topic-arn= attribute-name= attribute-value=
      subscribe @ topic-arn= protocol= attributes= return-subscription-arn! notification-endpoint=
      tag-resource @ resource-arn= tags*
      unsubscribe @ subscription-arn=
      untag-resource @ resource-arn= tag-keys*
      verify-sms-sandbox-phone-number @ phone-number= one-time-password=
    sqs
      add-permission @ queue-url= label= aws-account-ids* actions*
      cancel-message-move-task @ task-handle=
      change-message-visibility @ queue-url= receipt-handle= visibility-timeout=
      change-message-visibility-batch @ queue-url= entries*
      create-queue @ queue-name= attributes= tags=
      delete-message @ queue-url= receipt-handle=
      delete-message-batch @ queue-url= entries*
      delete-queue @ queue-url=
      get-queue-attributes @ queue-url= attribute-names*
      get-queue-url @ queue-name= queue-owner-aws-account-id=
      list-dead-letter-source-queues @ queue-url= starting-token= page-size= max-items=
      list-message-move-tasks @ source-arn= max-results=
      list-queue-tags @ queue-url=
      list-queues @ queue-name-prefix= starting-token= page-size= max-items=
      purge-queue @ queue-url=
      receive-message @ queue-url= attribute-names* message-system-attribute-names* message-attribute-names* max-number-of-messages= visibility-timeout= wait-time-seconds= receive-request-attempt-id=
      remove-permission @ queue-url= label=
      send-message @ queue-url= message-body= delay-seconds= message-attributes= message-system-attributes= message-deduplication-id= message-group-id=
      send-message-batch @ queue-url= entries*
      set-queue-attributes @ queue-url= attributes=
      start-message-move-task @ source-arn= destination-arn= max-number-of-messages-per-second=
      tag-queue @ queue-url= tags=
      untag-queue @ queue-url= tag-keys*
  `;

  const long = (/** @type {string} */ s) => s.split(' ').map((n) => (n === '@' ? FORM : n.endsWith('!') ? ` --${n.slice(0, -1)} --no-${n.slice(0, -1)}` : ` --${n}`)).join('');
  /** @type {Map<string, string>} */
  const rows = new Map();
  let service = '';
  for (const l of LIST.split('\n')) {
    const m = /^ {4}( {2})?(\S+) ?(.*)$/.exec(l);
    if (m && !m[1]) service = m[2]; else if (m) rows.set(`${service} ${m[2]}`, m[3]);
  }
  /** @type {Map<string, string>} */
  const made = new Map();

  /**
   * 「ec2 run-instances」のオプションを、' --image-id= --dry-run … ' の形で返す（option-names.js と同じ形で、* は値を並べるもの）。
   * 一覧にない操作では空。hidden なら、リファレンスに書いていないものも入れる
   * @param {string} key
   * @param {boolean} [hidden]
   */
  root.AwsOptions = (key, hidden) => {
    const row = rows.get(key);
    if (row === undefined) return '';
    if (!made.has(key)) made.set(key, `${long(row || '')} `.replace(/ --(?= |$)/g, ''));
    return `${made.get(key)}${hidden ? `${long(SILENT).slice(1)} ` : ''}`;
  };
  root.AwsCommon = `${long(COMMON)} `;
})(typeof window !== 'undefined' ? window : globalThis);
