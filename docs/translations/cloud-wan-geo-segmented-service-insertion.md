# Service Insertion을 적용한 지리적 분할 AWS Cloud WAN 설계

> 원문: [Designing geo-segmented AWS Cloud WAN with service insertion](https://aws.amazon.com/blogs/networking-and-content-delivery/designing-geo-segmented-aws-cloud-wan-with-service-insertion/) · 게시일: 2026-10-29 · 저자: Abhishek Kumar

번역일: 2026-12-17

!!! warning "AI 번역 안내"
    이 글은 AI를 활용해 번역했습니다. 번역 과정에서 오류나 어색한 표현이 있을 수 있으므로, 정확한 내용은 원문을 확인하십시오. 이 번역은 AWS가 제공하는 공식 번역이 아닙니다.

!!! note
    리전, 요금, 한도 등은 원문 게시일 기준입니다. 최신 내용은 원문과 AWS 공식 문서를 확인하시기 바랍니다.

Service Insertion(서비스 삽입)을 적용해 지리적으로 분할된 [AWS Cloud WAN](https://aws.amazon.com/ko/cloud-wan/) 네트워크를 구축하려면 두 가지 요구 사항을 동시에 충족해야 합니다. 첫째, 네트워크 세그먼트 분할은 리전별 데이터 상주 요건을 지켜야 합니다. 유럽에서 시작된 트래픽은 유럽 안에 머물러야 하고, 북미 워크로드는 북미 안에 머물러야 합니다. 둘째, 보안 팀은 동서(east-west, 세그먼트 간), 권역 간(cross-geography), 남북(north-south, 인터넷 송신) 흐름을 모든 곳에서 일관된 정책으로 *중앙 집중식* 검사하기를 원합니다.

두 요구 사항을 동시에 충족하려는 순간 설계가 어려워집니다. 데이터 상주를 위한 제어와 중앙 집중식 검사를 위한 제어가 서로 영향을 주고, 이 상호 작용이 이 글의 모든 설계 결정을 좌우합니다. AWS Cloud WAN은 첫 번째 요구 사항을 *지리적 제한 세그먼트*(특정 엣지 로케이션에 고정된 세그먼트)로 해결합니다. 두 번째 요구 사항은 [AWS Cloud WAN Service Insertion](https://docs.aws.amazon.com/ko_kr/network-manager/latest/cloudwan/cloudwan-policy-service-insertion.html)과 *네트워크 기능 그룹(NFG, Network Function Group)*으로 해결합니다.

이 글에서는 이중 홉(dual-hop) 검사로 두 기능을 결합한, 바로 배포할 수 있는 4개 세그먼트·다중 리전 참조 아키텍처를 살펴봅니다. 그 과정에서 이 설계가 요구하는 결정도 다룹니다. 이중 홉과 단일 홉(single-hop)의 장단점, NFG 재사용 규칙, 세그먼트 쌍 제한, 그리고 처음부터 올바르게 설정해야 하는 검사 VPC(Virtual Private Cloud) 라우팅 요구 사항이 여기에 포함됩니다. 모든 결과는 실습 환경에서 검증했으며, 바로 배포할 수 있는 [AWS CloudFormation](https://aws.amazon.com/ko/cloudformation/) 템플릿을 함께 제공하는 aws-samples 저장소에서 받을 수 있습니다.

## 지리적 세그먼트와 NFG Service Insertion 결합

기존 AWS Cloud WAN Service Insertion 지침은 세그먼트와 NFG를 따로 다룹니다. 실제 다중 권역 배포에는 세 가지 검사 패턴이 모두 동시에 필요합니다. 권역 내 세그먼트 간 검사(한 권역 안에서 프로덕션과 비프로덕션 간), 권역 간 검사(북미 프로덕션과 유럽 프로덕션 간), 남북 검사(각 세그먼트의 인터넷 송신)입니다. 지리적 제한 세그먼트를 사용하면서 이 세 가지를 하나의 정책으로 표현하려고 할 때 제약 조건이 드러납니다.

## 참조 아키텍처

그림 1의 아키텍처는 코어 네트워크 엣지(CNE, Core Network Edge) 3개와 지리적 제한 세그먼트 4개로 구성된 *단일 글로벌 네트워크*를 사용합니다.

| **세그먼트** | **엣지 로케이션** | **용도** |
|---|---|---|
| `NorthAmericaProd` | us-east-1, us-west-2 | 북미 프로덕션 |
| `NorthAmericaNonProd` | us-east-1, us-west-2 | 북미 개발/테스트 |
| `EuropeProd` | eu-west-1 | EU 프로덕션 |
| `EuropeNonProd` | eu-west-1 | EU 개발/테스트 |

데이터 상주를 강제하는 것은 각 세그먼트의 `edge-locations` 제한입니다. 세그먼트의 연결(attachment)은 해당 세그먼트의 엣지 로케이션에서만 생성할 수 있으므로, 유럽 워크로드가 실수로 북미 CNE에 연결될 수 없습니다.

여기서는 모든 검사가 세그먼트 간 또는 송신 검사이므로 기본 세그먼트 구성으로 충분합니다.

검사는 NFG가 담당합니다. 이 글에서는 두 AWS 리전 모두에서 검사하는 *이중 홉* 모드를 권장하며, 이 모드에는 NFG 5개가 필요합니다.

| **NFG** | **범위** | **사용처** |
|---|---|---|
| `NorthAmericaNFG` | 북미 내 동서 검사 | `send-via`(이중 홉) |
| `EuropeNFG` | EU 내 동서 검사 | `send-via`(이중 홉) |
| `CrossGeoNFG` | 권역 간 검사 | `send-via`(이중 홉) |
| `NorthAmericaEgressNFG` | 북미 인터넷 송신 검사 | `send-to` |
| `EuropeEgressNFG` | EU 인터넷 송신 검사 | `send-to` |

동서 NFG 3개는 세그먼트 간 검사에 `send-via`를 사용합니다. 송신 NFG 2개는 인터넷 송신에 `send-to`를 사용합니다. 앞의 3개는 지리적 설계와 세그먼트 쌍 제약 조건에서 자연히 도출됩니다. 송신 NFG를 따로 두는 것은 뒤에서 설명할 이중 홉 재사용 제약 조건 때문입니다.

연결은 세그먼트 또는 NFG 중 하나에만 속할 수 있고, 둘 다에 속할 수는 없습니다. 또한 NFG마다 전용 검사 VPC가 필요합니다. VPC 하나는 특정 코어 네트워크에 대해 코어 네트워크 연결을 하나만 가질 수 있습니다. 같은 검사 VPC를 서로 다른 서브넷으로 여러 NFG에 연결할 수 없습니다. 또한 NFG마다 리전당 연결을 하나만 가질 수 있습니다. 그래서 그림 1에서는 NFG 5개에 검사 VPC 6개를 따로 사용합니다. `CrossGeoNFG`에는 리전마다 하나씩 필요하기 때문입니다.

![us-east-1, us-west-2, eu-west-1에 걸친 지리적 분할 AWS Cloud WAN 글로벌 네트워크의 아키텍처 다이어그램. 세그먼트 4개, NFG 5개, 검사 VPC, 북미와 유럽 간 이중 홉 검사를 보여 줍니다.](https://d2908q01vomqb2.cloudfront.net/5b384ce32d8cdef02bc3a139d4cac0a22bb029e8/2026/10/22/figure1-cloudwan-geo-nfg-geoscoped-docrange-v4.png)

코어 네트워크 정책은 이 설계를 세그먼트 작업 7개로 표현합니다. `send-to` 4개(세그먼트마다 해당 권역의 송신 NFG를 거치는 인터넷 송신 1개)와 이중 홉 `send-via` 3개(북미 Prod↔︎북미 Non-Prod, EU Prod↔︎EU Non-Prod, 권역 간 북미 Prod↔︎EU Prod)입니다. 정책의 핵심은 다음과 같습니다.

```json
{
  "segments": [
    {"name": "NorthAmericaProd", "edge-locations": ["us-east-1", "us-west-2"]},
    {"name": "NorthAmericaNonProd", "edge-locations": ["us-east-1", "us-west-2"]},
    {"name": "EuropeProd", "edge-locations": ["eu-west-1"]},
    {"name": "EuropeNonProd", "edge-locations": ["eu-west-1"]}
  ],
  "network-function-groups": [
    {"name": "NorthAmericaNFG", "require-attachment-acceptance": false},
    {"name": "EuropeNFG", "require-attachment-acceptance": false},
    {"name": "CrossGeoNFG", "require-attachment-acceptance": false},
    {"name": "NorthAmericaEgressNFG", "require-attachment-acceptance": false},
    {"name": "EuropeEgressNFG", "require-attachment-acceptance": false}
  ],
  "segment-actions": [
    {"action": "send-to", "segment": "NorthAmericaProd",
      "via": {"network-function-groups": ["NorthAmericaEgressNFG"]}},
    {"action": "send-to", "segment": "NorthAmericaNonProd",
      "via": {"network-function-groups": ["NorthAmericaEgressNFG"]}},
    {"action": "send-to", "segment": "EuropeProd",
      "via": {"network-function-groups": ["EuropeEgressNFG"]}},
    {"action": "send-to", "segment": "EuropeNonProd",
      "via": {"network-function-groups": ["EuropeEgressNFG"]}},
    {"action": "send-via", "mode": "dual-hop", "segment": "NorthAmericaProd",
      "when-sent-to": {"segments": ["NorthAmericaNonProd"]},
      "via": {"network-function-groups": ["NorthAmericaNFG"]}},
    {"action": "send-via", "mode": "dual-hop", "segment": "EuropeProd",
      "when-sent-to": {"segments": ["EuropeNonProd"]},
      "via": {"network-function-groups": ["EuropeNFG"]}},
    {"action": "send-via", "mode": "dual-hop", "segment": "NorthAmericaProd",
      "when-sent-to": {"segments": ["EuropeProd"]},
      "via": {"network-function-groups": ["CrossGeoNFG"]}}
  ]
}
```

이 코드 조각은 세그먼트, NFG, 세그먼트 작업을 보여 줍니다. 간결하게 보이려고 `attachment-policies` 블록은 생략했지만, 이 블록이 없으면 어떤 연결도 연결되지 않습니다. 연결과 세그먼트의 매핑, 그리고 `attachment-to-NFG` 매핑은 AWS Cloud WAN 연결 태그로 결정됩니다. 규칙은 규칙 번호가 낮은 것부터 순서대로 평가됩니다. 태그 기반 전체 규칙 집합은 [aws-samples 템플릿](https://github.com/aws-samples/sample-cloudwan-geo-segments-nfg-service-insertion)에 있습니다. 주목할 동작이 두 가지 있습니다. `send-via`는 양방향이므로 세그먼트 A에서 세그먼트 B로 가는 규칙이 B에서 A로 가는 방향도 자동으로 처리하며, 역방향 규칙을 따로 작성하지 않습니다. 그리고 `send-to`는 세그먼트의 기본 경로를 조정하므로 대상 CIDR을 받지 않습니다. 이중 스택 세그먼트에서 기본 경로는 `0.0.0.0/0`과 `::/0` 둘 다를 뜻합니다.

## 권역 간 트래픽에 전용 NFG가 필요한 이유: 세그먼트 쌍 제약 조건

북미 트래픽을 이미 검사하는 `NorthAmericaNFG`를 거쳐 북미 프로덕션에서 유럽 프로덕션으로 라우팅하면 된다고 생각할 수 있습니다. 하지만 콘솔은 정책을 생성할 때 다음 검증 오류로 이를 차단합니다.

> _A segment pair can only use ONE NFG for all send-via actions between them. Error: Segments X and Y are configured to use network function group A but are also configured to use network function group B_
>
> (세그먼트 쌍은 둘 사이의 모든 send-via 작업에 NFG 하나만 사용할 수 있다는 뜻입니다.)

제한은 명확합니다. 특정 세그먼트 쌍은 모든 `send-via` 작업에서 정확히 NFG 하나만 사용할 수 있습니다. `NorthAmericaProd`는 `NorthAmericaNonProd`와의 검사에 계속 `NorthAmericaNFG`를 사용할 수 있습니다. 이는 다른 세그먼트 쌍이기 때문입니다. 하지만 북미 프로덕션 ↔︎ 유럽 프로덕션 쌍에는 두 권역 NFG가 모두 후보가 됩니다. 두 리전 모두에 검사 연결을 둔 전용 `CrossGeoNFG`를 사용하면 권역 간 검사가 명시적으로 드러나고, 권역 NFG는 권역 내 검사에만 집중할 수 있습니다.

## 이중 홉과 단일 홉 비교

AWS Cloud WAN은 두 가지 `send-via` 모드를 제공합니다. *이중 홉*은 출발 리전 *및* 목적지 리전 모두에서 트래픽을 검사합니다. *단일 홉*은 결정론적으로 선택된 리전 하나에서 트래픽을 한 번 검사합니다.

실습 환경에서 검증한 장단점은 다음과 같습니다.

| **항목** | **이중 홉(권장)** | **단일 홉(더 가벼운 대안)** |
|---|---|---|
| 이 설계의 NFG 수 | 5 | 3 |
| 검사 횟수 | 2(리전을 넘어 양쪽 끝에서) | 1(쌍에 대해 리전 하나에서) |
| 리전별 제어 | 각 리전이 독립적으로 검사 | 리전 하나가 쌍 전체를 검사 |
| `send-to`와 NFG 재사용 | **차단됨**(별도 송신 NFG 필요) | 허용됨 |
| 권역 간 지연 시간 오버헤드 | 더 높음(이중 검사) | 더 낮음(단일 검사) |
| 정책 복잡도 | 더 높음 | 더 낮음 |

양쪽 끝에서 검사하면 리전마다 자체 인바운드·아웃바운드 적용 지점을 가지므로 이중 홉을 기본값으로 권장합니다. 이는 대부분의 규정 준수 팀과 보안 팀이 기대하는 대칭 모델입니다. 그 대가로 NFG가 더 많이 필요하고 검사를 한 번 더 거칩니다. 두 번째 검사는 리전을 넘을 때만 적용됩니다. 한 리전 안에서는 NFG 라우팅 테이블이 곧바로 목적지 연결을 가리키므로 트래픽은 방향마다 한 번씩 검사됩니다.

이 설계에서 이중 홉에 NFG가 3개가 아니라 5개 필요한 이유는, 정책이 실패하기 전까지는 알아채기 어려운 [문서화된 제약 조건](https://docs.aws.amazon.com/ko_kr/network-manager/latest/cloudwan/cloudwan-policy-service-insertion.html#cloudwan-policy-service-insertion-modes) 때문입니다.

> _An NFG used in a dual-hop send-via action can’t also be used for a send-to action. Error: the network function group X can’t be used in both dual-hop and either single-hop mode or send-to action_
>
> (이중 홉 send-via 작업에 사용한 NFG는 send-to 작업에 함께 사용할 수 없다는 뜻입니다.)

따라서 검사 NFG 3개는 `send-to` 송신을 처리할 수 없으므로, 설계에 전용 송신 NFG 2개가 더 필요해 모두 5개가 됩니다.

관련 제약 조건으로, 한 세그먼트에서 모드를 섞어 쓸 수도 없습니다.

> _A segment can’t participate in both single-hop and dual-hop send-via modes simultaneously. Error: segment X is used with multiple modes in send-via segment actions_
>
> (한 세그먼트가 단일 홉과 이중 홉 send-via 모드에 동시에 참여할 수 없다는 뜻입니다.)

`NorthAmericaProd`는 권역 내 검사에 이중 홉을 사용하므로 권역 간 작업도 반드시 이중 홉이어야 합니다. 구축하기 전에 세그먼트별로 모드를 정합니다.

**단일 홉을 선택할 때:** 한쪽에서만 검사하면 되는 경우에 단일 홉을 선택합니다. 예를 들어 트래픽이 이미 한 번 검사되는 온프레미스 헤어핀 모델이 여기에 해당합니다.

## 오류 없이 실패하는 제약 조건: 검사 VPC 라우팅

앞의 제약 조건들은 정책을 생성할 때 콘솔 검증 오류로 드러납니다. 반면 검사 VPC 라우팅 요구 사항은 잘못 구성해도 아무 오류가 발생하지 않습니다. 정책은 문제없이 배포되고 연결은 **Available** 상태가 됩니다. 그런데도 트래픽은 아무 표시 없이 삭제됩니다. 원인은 평범한 VPC 라우팅입니다. 어플라이언스가 검사한 패킷을 다시 내보낸 뒤, 검사 서브넷의 라우팅 테이블에 코어 네트워크로 돌아가는 명시적 경로가 있어야 합니다. 그렇지 않으면 VPC가 패킷을 삭제합니다.

동서 검사 VPC(`send-via`가 사용하는 NFG에 연결된 VPC)에는 라우팅 테이블이 2개 필요합니다.

```text
┌──────────────────────────────────────────────────────────┐
│ North America east-west inspection VPC (NorthAmericaNFG) │
│                                                          │
│  AWS Cloud WAN Subnet (hosts the AWS Cloud WAN ENI)      │
│    Route: 10.0.0.0/8               → inspection endpoint │
│    Route: 2001:db8:48ea:4000::/56  → inspection endpoint │
│    Route: 2001:db8:4d9d:bf00::/56  → inspection endpoint │
│                    ↓                                     │
│  Inspection Subnet (Gateway Load Balancer endpoint,      │
│                     AWS Network Firewall endpoint;       │
│                     appliance ENI in the lab)            │  
│    Route: 10.0.0.0/8               → Core Network        │
│    Route: 2001:db8:48ea:4000::/56  → Core Network        │
│    Route: 2001:db8:4d9d:bf00::/56  → Core Network        │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

AWS Cloud WAN 서브넷은 트래픽을 어플라이언스로 전달하고, 어플라이언스는 트래픽을 검사한 뒤 코어 네트워크로 돌아가는 경로가 필요합니다. 검사 서브넷에 이 반환 경로가 없으면, 어느 주소 체계이든 어플라이언스는 여전히 패킷을 받아 다시 내보냅니다. 하지만 VPC는 그 패킷을 보낼 곳이 없습니다. 로그도, 연결의 삭제된 패킷 지표도, 정책 오류도 없습니다. 연결 테스트를 해야만 문제를 발견할 수 있습니다.

문서화된 요구 사항 두 가지가 더 있습니다.

- 검사 VPC 연결에서 **어플라이언스 모드를 켭니다**. 그러면 흐름의 양방향이 같은 가용 영역(AZ)에 고정됩니다(대칭 라우팅).
- 이중 스택 설계에서는 연결의 **IPv6 지원을 켭니다**. 이 설정이 없으면 VPC의 IPv6 접두사가 세그먼트나 NFG 라우팅 테이블에 나타나지 않습니다. VPC, 서브넷, 어플라이언스 인터페이스가 모두 IPv6 주소를 갖고 있어도 마찬가지입니다. 반환 경로 누락과 마찬가지로 아무 오류도 발생하지 않습니다.

중앙 집중식 IPv6 송신을 사용하려면 송신 어플라이언스에서 워크로드의 IPv6 출발지 주소를 변환합니다.

## 권역 간 동서 트래픽과 패킷이 보여 주는 것

그림 2는 us-east-1과 eu-west-1에 걸친 AWS Cloud WAN 코어 네트워크를 보여 주며, `NorthAmericaProd`, `EuropeProd`, 권역 간 NFG 영역이 표시되어 있습니다. 정방향 흐름은 `EuropeProd` VPC에 도달하기 전에 각 리전의 CrossGeo 검사 VPC에서 검사됩니다. 세그먼트 라우팅 테이블과 두 리전의 NFG 라우팅 테이블도 함께 표시됩니다.

![NorthAmericaProd에서 CrossGeoNFG를 거쳐 EuropeProd로 가는 권역 간 동서 트래픽 다이어그램. us-east-1과 eu-west-1에서 검사되며, 각 단계에서 사용하는 세그먼트 라우팅 테이블과 NFG 라우팅 테이블을 보여 줍니다.](https://d2908q01vomqb2.cloudfront.net/5b384ce32d8cdef02bc3a139d4cac0a22bb029e8/2026/10/28/figure2-intergeo-ew-flow-docrange-v4-1-1.png)

**(A)** `NorthAmericaProd` VPC 라우팅 테이블이 `10.102.0.0/24`를 AWS Cloud WAN 연결을 대상으로 매칭해 패킷을 코어 네트워크로 보냅니다.

**(B)** us-east-1 엣지의 `NorthAmericaProd` 세그먼트 라우팅 테이블이 `10.102.0.0/24`를 us-east-1 CrossGeo 검사 VPC를 대상으로 매칭합니다.

**(C)** us-east-1의 어플라이언스가 패킷을 검사한 뒤 코어 네트워크로 돌려보냅니다.

**(D)** 이제 연결은 `CrossGeoNFG`에 속하며, 이중 홉이라는 이름은 바로 여기서 나옵니다. us-east-1 엣지의 NFG 라우팅 테이블은 `10.102.0.0/24`의 대상으로 워크로드가 아니라 eu-west-1의 CrossGeo 검사 VPC를 가리킵니다.

**(E)** eu-west-1의 어플라이언스가 패킷을 검사한 뒤 코어 네트워크로 돌려보냅니다.

**(F)** eu-west-1 엣지의 `CrossGeoNFG` 라우팅 테이블 조회에서 `10.102.0.0/24`가 `EuropeProd` VPC 연결을 대상으로 매칭됩니다. 반환 트래픽은 같은 경로를 반대로 따라가며 두 리전 모두에서 검사됩니다.

**IPv6:** B, D, F 단계에서 `10.102.0.0/24` 대신 `2001:db8:0a18:6c00::/56`이 사용될 뿐 경로는 동일합니다.

```text
# NA-side CrossGeoNFG appliance (us-east-1): inspects first
10:55:23.441388 ens5 In IP 10.100.0.153 > 10.102.0.169: ICMP echo request
10:55:23.441406 ens5 Out IP 10.100.0.153 > 10.102.0.169: ICMP echo request
10:55:23.512106 ens5 In IP 10.102.0.169 > 10.100.0.153: ICMP echo reply
10:55:23.512124 ens5 Out IP 10.102.0.169 > 10.100.0.153: ICMP echo reply

# EU-side CrossGeoNFG appliance (eu-west-1): inspects again
10:55:23.476985 ens5 In IP 10.100.0.153 > 10.102.0.169: ICMP echo request
10:55:23.476997 ens5 Out IP 10.100.0.153 > 10.102.0.169: ICMP echo request
10:55:23.477698 ens5 In IP 10.102.0.169 > 10.100.0.153: ICMP echo reply
10:55:23.477701 ens5 Out IP 10.102.0.169 > 10.100.0.153: ICMP echo reply
```

IPv6에서도 같은 경로를 따릅니다.

```text
# NA-side CrossGeoNFG appliance (us-east-1): inspects first
13:59:39.031572 ens5 In IP6 2001:db8:48ea:4002::3812 > 2001:db8:0a18:6c02::dbc8: ICMP6, echo request, seq 1
13:59:39.031593 ens5 Out IP6 2001:db8:48ea:4002::3812 > 2001:db8:0a18:6c02::dbc8: ICMP6, echo request, seq 1
13:59:39.104066 ens5 In IP6 2001:db8:0a18:6c02::dbc8 > 2001:db8:48ea:4002::3812: ICMP6, echo reply, seq 1
13:59:39.104086 ens5 Out IP6 2001:db8:0a18:6c02::dbc8 > 2001:db8:48ea:4002::3812: ICMP6, echo reply, seq 1

# EU-side CrossGeoNFG appliance (eu-west-1): inspects again
13:59:39.068221 ens5 In IP6 2001:db8:48ea:4002::3812 > 2001:db8:0a18:6c02::dbc8: ICMP6, echo request, seq 1
13:59:39.068243 ens5 Out IP6 2001:db8:48ea:4002::3812 > 2001:db8:0a18:6c02::dbc8: ICMP6, echo request, seq 1
13:59:39.069307 ens5 In IP6 2001:db8:0a18:6c02::dbc8 > 2001:db8:48ea:4002::3812: ICMP6, echo reply, seq 1
13:59:39.069314 ens5 Out IP6 2001:db8:0a18:6c02::dbc8 > 2001:db8:48ea:4002::3812: ICMP6, echo reply, seq 1
```

두 흐름 모두 패킷 손실 없이 완료되었습니다. 각 어플라이언스에서 패킷이 도착하고(`In`) 다시 내보내지는(`Out`) 것을 볼 수 있습니다. us-east-1에서 검사 서브넷의 반환 경로를 제거해도 이 캡처는 달라지지 않습니다. 요청은 여전히 도착하고 다시 내보내지지만, 그 뒤 VPC에서 패킷이 삭제되어 응답이 돌아오지 않습니다. 두 번째 검사가 일어나지 않으므로 eu-west-1 어플라이언스에는 아무것도 캡처되지 않습니다. 따라서 어느 어플라이언스에서도 장애가 드러나지 않습니다.

## 별도의 글로벌 네트워크를 고려할 때

권역 간 트래픽이 드물거나 이미 [AWS Direct Connect](https://aws.amazon.com/ko/directconnect/)와 온프레미스를 거쳐 흐른다면, 권역마다 별도의 글로벌 네트워크를 두어 이러한 제약 조건을 완전히 피할 수 있습니다. 각 권역은 NFG 하나를 사용하며, 권역 간 세그먼트 작업도 모드 충돌도 없습니다. 대신 권역 간 연결이 AWS Cloud WAN 밖([AWS Transit Gateway](https://aws.amazon.com/ko/transit-gateway/) 피어링 또는 온프레미스 헤어핀)으로 옮겨 가므로, 이를 직접 설계하고 운영해야 합니다.

## 배포하기

바로 배포할 수 있는 전체 참조 구성은 [sample-cloudwan-geo-segments-nfg-service-insertion](https://github.com/aws-samples/sample-cloudwan-geo-segments-nfg-service-insertion) 저장소에 게시되어 있습니다. 여기에는 코어 네트워크와 정책용 CloudFormation 템플릿, 파라미터로 구성하는 워크로드 VPC와 검사 VPC, 그리고 방화벽을 대신하는 [Amazon Elastic Compute Cloud(Amazon EC2)](https://aws.amazon.com/ko/ec2/) 패킷 전달기가 포함되어 있습니다. 저장소의 [docs/nfg-constraints.md](https://github.com/aws-samples/sample-cloudwan-geo-segments-nfg-service-insertion/blob/main/docs/nfg-constraints.md)에는 문서화되었거나 실습 환경에서 검증한 모든 제약 조건이 정확한 오류 메시지와 함께 정리되어 있습니다. 템플릿은 이 글에서 설명한 이중 홉 정책을 배포합니다. 단일 홉 변형을 실행하려면 각 `send-via` 모드를 바꾸고 `send-to` 작업이 권역 NFG를 가리키도록 합니다. 프로덕션에서는 EC2 전달기를 [AWS Network Firewall](https://aws.amazon.com/ko/network-firewall/) 또는 [Gateway Load Balancer](https://aws.amazon.com/ko/elasticloadbalancing/gateway-load-balancer/) 뒤의 어플라이언스 집합으로 교체합니다. 어느 쪽이든 AWS Cloud WAN 정책과 검사 VPC 라우팅은 동일합니다.

## 비용 고려 사항

AWS Cloud WAN 요금은 CNE당, 연결당, 처리된 데이터 GB당 부과됩니다. 검사 어플라이언스 요금은 별도로 부과됩니다. 이중 홉은 세 가지 측면에서 비용이 더 듭니다. 첫째, NFG가 더 많이 필요하므로 검사 VPC 연결도 더 많아집니다. 둘째, 권역 간 흐름이 리전 하나가 아니라 두 리전 모두에서 검사 VPC 연결을 거칩니다. 따라서 연결 홉 한 번이 아니라 두 번에 대한 데이터 처리 요금을 냅니다. 셋째, 권역 간 트래픽은 CNE 사이에서 리전을 넘나듭니다. 이 때문에 데이터 처리 요금에 더해 GB당 리전 간 데이터 전송 요금이 추가됩니다. 보안 정책상 리전별 검사가 필요하지 않다면 단일 홉을 사용해 두 번째 검사와 NFG 2개를 없앨 수 있습니다. 현재 요금은 AWS Cloud WAN [요금](https://aws.amazon.com/ko/cloud-wan/pricing/) 페이지를 참조하십시오.

## 결론

지리적 제한 세그먼트와 NFG Service Insertion을 결합하려면 몇 가지 제약 조건을 미리 계획해야 합니다. 깔끔한 정책은 다섯 부분으로 구성됩니다.

- 데이터 상주를 위한 지리적 제한 세그먼트
- 각 리전이 독립적으로 검사하도록 검사 NFG 3개를 거치는 이중 홉 `send-via`
- 인터넷으로 향하는 트래픽을 위한 전용 송신 NFG 2개
- 모든 동서 검사 VPC의 라우팅 테이블 2개
- 전체에 걸쳐 켜 둔 어플라이언스 모드

테스트 계정에 [참조 템플릿](https://github.com/aws-samples/sample-cloudwan-geo-segments-nfg-service-insertion)을 배포하고, 자체 라우팅 테이블과 캡처로 흐름을 추적해 봅니다. 그런 다음 EC2 전달기를 AWS Network Firewall 또는 자체 어플라이언스 집합으로 교체합니다. 자세한 내용은 [AWS Cloud WAN Service Insertion 설명서](https://docs.aws.amazon.com/ko_kr/network-manager/latest/cloudwan/cloudwan-policy-service-insertion.html)와 정책 [예제](https://docs.aws.amazon.com/ko_kr/network-manager/latest/cloudwan/cloudwan-policy-examples-service-insertion.html)를 참조하십시오.

---

## 저자 소개

<div class="author-card" markdown>

![Abhishek Kumar](https://d2908q01vomqb2.cloudfront.net/5b384ce32d8cdef02bc3a139d4cac0a22bb029e8/2026/10/19/NetCDNBlog-1797-3.jpg){ .off-glb width="100" height="133" }

<div class="author-card__body" markdown>

**Abhishek Kumar**
{ .author-card__name }

Abhishek은 Amazon Web Services의 Senior Technical Account Manager로, 엔터프라이즈 고객을 지원하며 Networking TFC(Technical Field Community)에 소속되어 있습니다. AWS Direct Connect, AWS Transit Gateway, AWS Cloud WAN을 아우르는 하이브리드 연결과 네트워크 아키텍처를 고객과 함께 다루며, 고객이 복원력을 검토하고 다중 리전 네트워크를 설계하도록 돕습니다.

</div>
</div>
