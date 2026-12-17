# AWS Cloud WAN의 중앙 집중식 수신 트래픽 검사 아키텍처

> 원문: [Centralized ingress inspection architecture in AWS Cloud WAN](https://aws.amazon.com/blogs/networking-and-content-delivery/centralized-ingress-inspection-architecture-in-aws-cloud-wan/) · 게시일: 2026-04-21 · 저자: Vihar Kodakandla, Mandar Alankar

번역일: 2026-12-17

!!! warning "AI 번역 안내"
    이 글은 AI를 활용해 번역했습니다. 번역 과정에서 오류나 어색한 표현이 있을 수 있으므로, 정확한 내용은 원문을 확인하십시오. 이 번역은 AWS가 제공하는 공식 번역이 아닙니다.

!!! note
    리전, 요금, 한도 등은 원문 게시일 기준입니다. 최신 내용은 원문과 AWS 공식 문서를 확인하시기 바랍니다.

이 글에서는 [AWS Cloud WAN](https://aws.amazon.com/ko/cloud-wan/)을 사용해 검사 기능을 갖춘 중앙 집중식 인터넷 수신(ingress)을 구현하는 아키텍처 패턴을 살펴봅니다. 실제 예시와 배포 시나리오를 따라가며 여러 설계 고려 사항과 중앙 집중식 인터넷 송신(egress)과의 통합 전략을 검토합니다. 또한 AWS Cloud WAN의 코어 네트워킹 기능을 [AWS Network Firewall](https://aws.amazon.com/ko/network-firewall/), [Application Load Balancer](https://aws.amazon.com/ko/elasticloadbalancing/application-load-balancer/)(ALB), [Network Load Balancer](https://aws.amazon.com/ko/elasticloadbalancing/network-load-balancer/)(NLB) 같은 다른 AWS 네트워킹 서비스와 함께 사용해, 조직의 요구 사항에 맞는 견고하고 안전한 인터넷 수신 아키텍처를 구축하는 방법을 보여 드립니다.

AWS Cloud WAN은 관리형 광역 네트워킹 서비스입니다. 여러 [Amazon Web Services(AWS) 리전](https://aws.amazon.com/ko/about-aws/global-infrastructure/regions_az/)과 온프레미스 위치에서 실행되는 리소스를 프라이빗하게 연결하는 통합 글로벌 네트워크를 구축, 관리, 모니터링할 수 있습니다. 중앙 대시보드에서 네트워크 정책을 정의하고, 라우팅을 자동화하고, 전체 인프라의 네트워크 상태와 성능을 시각화할 수 있으므로, 전통적으로 복잡했던 글로벌 네트워크 구축과 운영 작업이 간소해집니다.

조직은 분산된 애플리케이션 전반에서 일관된 보안 통제와 규정 준수 요구 사항을 유지하기 위해 검사 기능을 갖춘 중앙 집중식 네트워크 아키텍처를 구현하는 경우가 많습니다. 보안 팀은 이 구조를 사용해 인터넷으로 향하는 모든 트래픽을 중앙 검사 지점으로 모으고, 그곳에서 침입 탐지/방지 시스템(IDS/IPS), 웹 애플리케이션 방화벽(WAF), 데이터 유출 방지(DLP) 도구 같은 포괄적인 보안 조치를 구현할 수 있습니다. 이러한 보안 통제를 중앙 집중화하면 공격 표면을 줄이고, 보안 운영을 간소화하고, 클라우드 환경 전체에 균일한 정책을 적용할 수 있습니다.

## 인터넷 수신을 위한 분산 배포 모델

분산 수신 배포 모델에서는 각 애플리케이션 [Amazon Virtual Private Cloud](https://aws.amazon.com/ko/vpc/)(Amazon VPC)가 자체 [인터넷 게이트웨이](https://docs.aws.amazon.com/ko_kr/vpc/latest/userguide/VPC_Internet_Gateway.html)를 통해 인터넷에서 직접 트래픽을 받도록 구성하고, 검사를 위한 방화벽 어플라이언스나 Network Firewall 엔드포인트를 로컬에 배포합니다.

### 분산 배포 모델의 장점

- **단순한 트래픽 흐름:** 인터넷에서 애플리케이션으로 직접 라우팅하므로 지연 시간과 네트워크 홉이 줄어듭니다.
- **격리된 장애 도메인:** 한 VPC의 문제가 다른 애플리케이션에 영향을 주지 않습니다.
- **독립적인 확장:** 각 애플리케이션이 수신 용량을 독립적으로 확장할 수 있습니다.

### 분산 배포 모델의 단점

- **운영 복잡성:** VPC마다 전용 방화벽 인프라를 관리해야 하므로 운영 부담이 몇 배로 늘고 구성 드리프트 위험이 커집니다.
- **정책 관리:** 분산된 여러 방화벽 인스턴스에서 보안 정책을 일관되게 유지하는 데 상당한 운영 부담이 따릅니다.
- **비용 비효율:** VPC마다 리소스(방화벽, 게이트웨이, 엔드포인트)를 중복으로 두어야 하므로 규모가 커질수록 전체 비용이 늘어납니다.

분산 아키텍처를 사용할 수 없는 경우도 있습니다. 예를 들어 애플리케이션 VPC에 인터넷 게이트웨이를 허용하지 않는 정책이 있거나, 조직이 인터넷을 오가는 모든 트래픽이 AWS Cloud WAN을 거치도록 요구하는 경우입니다. 이러한 보안 요구 사항을 해결하려면 운영 부담을 줄이면서 일관된 보안 통제를 제공하는 중앙 집중식 아키텍처를 사용할 수 있습니다. 또한 이 중앙 집중식 방식을 사용하면 인터넷 게이트웨이 연결을 특정 VPC로 중앙에서 제한해 인터넷 액세스를 통제할 수 있습니다.

분산 방화벽 배포 패턴과 중앙 집중식 방화벽 배포 패턴을 자세히 비교한 내용은 [Design your firewall deployment for internet ingress traffic flows](https://aws.amazon.com/blogs/networking-and-content-delivery/design-your-firewall-deployment-for-internet-ingress-traffic-flows)를 참조하십시오.

## AWS Cloud WAN을 사용한 중앙 집중식 인터넷 수신 아키텍처

중앙 집중식 수신 배포 모델에서는 AWS 네트워크로 들어오는 모든 트래픽이 보안 어플라이언스를 호스팅하는 Ingress VPC를 거칩니다. 트래픽은 그곳에서 AWS Cloud WAN을 통해 다른 VPC에 있는 대상 애플리케이션으로 전달됩니다.

이 섹션에서는 AWS Cloud WAN을 사용하는 일반적인 중앙 집중식 인터넷 수신 아키텍처 두 가지를 자세히 살펴봅니다. 각 설계 패턴을 검토하고, 이 구성에서 트래픽이 어떻게 이동하는지 이해할 수 있도록 패킷 흐름을 자세히 분석합니다.

- 시나리오 1: Ingress VPC와 Application VPC가 같은 리전에 있는 경우
- 시나리오 2: Ingress VPC와 Application VPC가 서로 다른 AWS 리전에 있는 경우

### 시나리오 1: Ingress VPC와 Application VPC가 같은 리전에 있는 경우

첫 번째 시나리오에서는 Ingress VPC와 Application VPC가 모두 같은 리전에 있는 배포를 살펴봅니다. 이 패턴은 관리를 간소화하고 보안 통제와 애플리케이션 사이의 지연 시간을 낮춰야 하는 조직에 적합합니다. 패킷이 보안 어플라이언스를 거쳐 보안 정책을 준수하면서 의도한 대상에 도달하는 과정을 분석합니다.

그림 1은 리전마다 전용 Ingress VPC와 Application VPC를 두는 중앙 집중식 수신 아키텍처를 보여 줍니다. AWS Cloud WAN 코어 네트워크는 세그먼트 두 개를 사용합니다.

- **Ingress 세그먼트:** Ingress VPC(인터넷 게이트웨이, Network Firewall 엔드포인트, ALB 포함)가 Ingress 세그먼트에 연결됩니다.
- **Application 세그먼트:** Application VPC(인터넷 게이트웨이 없이 워크로드를 호스팅)가 Application 세그먼트에 연결됩니다.

이 글에서는 Network Firewall을 사용한 중앙 집중식 검사를 보여 드리지만, 이 아키텍처 개념과 트래픽 흐름 패턴은 서드 파티 방화벽 솔루션과 함께 [Gateway Load Balancer(GWLB)](https://aws.amazon.com/ko/elasticloadbalancing/gateway-load-balancer/)를 배포하는 경우에도 그대로 적용됩니다.

중앙 집중식 인터넷 수신 아키텍처에서는 Ingress VPC에 로드 밸런서(NLB/ALB)가 반드시 있어야 합니다. AWS Cloud WAN은 계층 3에서 동작하므로, 인터넷 연결 애플리케이션에 필요한 계층 7(HTTP/HTTPS) 또는 계층 4(TCP/UDP) 로드 밸런싱과 애플리케이션 처리를 수행할 수 없기 때문입니다. 이 아키텍처에서 인터넷 트래픽은 먼저 Ingress VPC(인터넷 게이트웨이가 있는 VPC)의 로드 밸런서에 도달한 다음, AWS Cloud WAN을 거쳐 프라이빗 Application VPC로 라우팅되어야 합니다.

듀얼 스택 애플리케이션의 경우 Ingress VPC의 로드 밸런서가 인터넷 클라이언트로부터 IPv4와 IPv6 트래픽을 모두 받도록 구성할 수 있습니다. 단, Application VPC의 대상은 IPv4 주소만 사용해야 한다는 점에 유의하십시오. IPv6 대상에는 IP 유형 대상만 지원되고, IPv6 주소는 로드 밸런서와 같은 VPC의 IPv6 주소 공간에 속해야 하기 때문입니다. 피어링된 VPC나 [AWS Transit Gateway](https://aws.amazon.com/ko/transit-gateway/), AWS Cloud WAN, [AWS Direct Connect](https://aws.amazon.com/ko/directconnect/)로 연결된 네트워크의 IPv6 주소는 대상으로 지정할 수 없습니다. 자세한 내용은 [Scaling the dual-stack network design in AWS](https://docs.aws.amazon.com/ko_kr/whitepapers/latest/ipv6-on-aws/scaling-the-dual-stack-network-design-in-aws.html) 문서를 참조하십시오.

#### 아키텍처

코어 네트워크 정책은 다음과 같이 구성합니다.

- 양방향 트래픽 흐름을 위해 Ingress 세그먼트와 Application 세그먼트 간 공유를 활성화합니다.

!!! note "참고"
    이 글에서는 Application 세그먼트 하나를 사용하지만, 실제 배포에는 보통 여러 환경(Production, Development, Staging)을 나타내는 세그먼트가 여러 개 있습니다. 세그먼트 공유를 사용하면 Ingress 세그먼트가 이렇게 격리된 모든 세그먼트에 중앙 집중식 검사를 제공할 수 있습니다.

![그림 1: Ingress VPC와 Application VPC가 같은 리전에 있는 구성](https://d2908q01vomqb2.cloudfront.net/5b384ce32d8cdef02bc3a139d4cac0a22bb029e8/2026/04/11/Figure-1-without-description.drawio.png)
*그림 1: Ingress VPC와 Application VPC가 같은 리전에 있는 구성*

이 구성은 서로 다른 환경 간에 워크로드를 엄격하게 격리하면서 트래픽을 중앙에서 검사하도록 보장합니다.

#### 패킷 흐름 살펴보기

이 섹션에서는 그림 2에 나타낸 패킷 흐름을 살펴봅니다.

![외부 클라이언트에서 출발해 Ingress VPC의 방화벽과 ALB를 거치고, Ingress 세그먼트와 Application 세그먼트 간 세그먼트 공유를 통해 Cloud WAN Core Network Edge를 지나, Application VPC의 워크로드 리소스에서 끝나는 트래픽 경로를 번호로 표시한 AWS Cloud WAN 패킷 흐름도. us-east-1 리전에서 라우팅 테이블, 여러 가용 영역의 서브넷, Cloud WAN 연결(association)을 거치는 양방향 트래픽 흐름을 13단계로 보여 줍니다.](https://d2908q01vomqb2.cloudfront.net/5b384ce32d8cdef02bc3a139d4cac0a22bb029e8/2026/04/11/Figure-2-without-Description.drawio.png)
*그림 2: Ingress VPC와 Application VPC가 같은 리전에 있을 때의 패킷 흐름*

##### 정방향 트래픽 흐름

1. 인터넷의 클라이언트가 ALB의 도메인 이름을 확인해 퍼블릭 IPv4 주소(또는 IPv6 글로벌 유니캐스트 주소)를 얻고, AZ-A의 노드에 연결합니다.
2. 인터넷 게이트웨이는 [게이트웨이 라우팅 테이블](https://docs.aws.amazon.com/ko_kr/vpc/latest/userguide/gateway-route-tables.html)을 사용해 수신 라우팅을 수행하고, Firewall 서브넷 내 AZ-A에 배포된 Network Firewall 엔드포인트로 패킷을 보냅니다.
3. 방화벽 어플라이언스는 구성된 보안 정책을 평가해 트래픽 허용 또는 거부를 결정합니다. 허용된 트래픽은 방화벽 엔드포인트에서 Public 서브넷의 ALB로 전달됩니다.
4. ALB는 IP 기반 대상 그룹으로 트래픽을 분산합니다. 이 트래픽은 AWS Cloud WAN 연결(attachment)을 거쳐 AWS Cloud WAN의 지정된 Ingress 세그먼트로 전달됩니다.
5. AWS Cloud WAN은 Ingress 세그먼트에서 Application VPC로 트래픽을 라우팅합니다.
6. 트래픽은 대상 Application VPC로 들어가 NLB 서브넷의 내부 [Network Load Balancer(NLB)](https://aws.amazon.com/ko/elasticloadbalancing/network-load-balancer/)가 처리합니다. 내부 NLB의 고정 IP 주소를 등록하려면 인터넷 연결 ALB는 반드시 대상 유형으로 IP를 사용해야 합니다.
7. NLB는 네트워크 계층 로드 밸런싱을 수행해 [Amazon Elastic Compute Cloud(Amazon EC2)](https://aws.amazon.com/ko/ec2/) 인스턴스에서 호스팅되는 백엔드 애플리케이션 대상으로 트래픽을 분산합니다.

##### 반환 트래픽 흐름

1. Application VPC의 EC2 인스턴스가 NLB에 응답합니다.
2. NLB는 반환 트래픽을 처리해 응답을 AWS Cloud WAN Application 세그먼트로 다시 전달합니다.
3. AWS Cloud WAN은 반환 패킷을 Application 세그먼트에서 Ingress VPC로 다시 라우팅합니다.
4. 반환 트래픽은 AWS Cloud WAN 연결(attachment)을 통해 Ingress VPC로 들어가 ALB로 전달됩니다.
5. ALB는 반환 트래픽을 처리해, 원래 트래픽이 들어온 AZ와 같은 AZ의 Network Firewall 엔드포인트로 전달합니다.
6. 방화벽이 반환 트래픽을 검증한 뒤, 패킷은 인터넷 게이트웨이를 거쳐 처음 요청한 인터넷 클라이언트로 돌아갑니다.

이 아키텍처는 AWS 리전마다 단일 적용 지점을 제공하므로 중복이 줄고 정책 관리가 간소해집니다. AWS Cloud WAN은 서로 다른 네트워크 세그먼트와 환경 간의 격리를 유지하면서, 검사를 마친 트래픽을 알맞은 Application VPC로 라우팅합니다.

#### 다중 리전 수신 확장

이 아키텍처는 여러 리전에 전용 Ingress VPC를 배포해 여러 검사 리전을 지원하도록 확장할 수 있습니다. 그림 3과 같이 리전별 Ingress VPC는 각각 자체 인터넷 게이트웨이와 Network Firewall 엔드포인트를 갖습니다. 이렇게 하면 지리적으로 분산된 검사 기능을 제공하면서, 애플리케이션은 비즈니스 요구 사항에 따라 중앙 집중식 또는 분산형으로 둘 수 있습니다. 이 방식은 모든 진입 지점에서 일관된 보안 태세를 유지하면서 리전 수준의 이중화, 글로벌 사용자를 위한 지연 시간 단축, 데이터 주권 요구 사항 준수를 제공합니다.

![그림 3: 다중 리전 수신 확장](https://d2908q01vomqb2.cloudfront.net/5b384ce32d8cdef02bc3a139d4cac0a22bb029e8/2026/04/11/Figure3-without-description.drawio.png)
*그림 3: 다중 리전 수신 확장*

### 시나리오 2: Ingress VPC와 Application VPC가 서로 다른 AWS 리전에 있는 경우

이 시나리오에서는 AWS Cloud WAN의 글로벌 백본을 사용해 한 리전의 중앙 집중식 Ingress VPC에서 다른 리전에 배포된 Application VPC로 트래픽을 라우팅합니다. 일부 조직은 리전 간 지연 시간이 약간 늘어나는 것을 감수하고, 수신 인프라를 통합하거나 비용을 줄이거나 다중 리전 환경 전반의 보안 정책 관리를 단순화하기 위해 이 방식을 선택할 수 있습니다. 이 패턴은 기술적으로 가능하지만, 프로덕션 워크로드에 도입하기 전에 복원력에 미치는 영향을 검토해 볼 필요가 있습니다. 리전 진입 지점이 하나뿐이면 Ingress VPC의 리전 장애나 잘못된 구성이 다른 리전의 애플리케이션까지 영향 범위를 넓힐 수 있습니다. 조직은 이러한 고려 사항을 자체 비용, 운영, 지연 시간 요구 사항과 신중하게 비교하는 것이 좋습니다.

복원력과 성능이 우선인 다중 리전 배포에서는 "다중 리전 수신 확장" 섹션에서 설명한 대로 각 리전에 Application VPC와 함께 전용 Ingress VPC를 배포할 것을 권장합니다. 이 방식은 글로벌 네트워크 전반에서 일관된 보안 통제를 유지하면서 리전 수준의 이중화, 글로벌 사용자를 위한 낮은 지연 시간, 좁은 영향 범위를 제공합니다.

#### 아키텍처

그림 4는 이 패턴을 보여 줍니다. Application VPC는 us-east-1(버지니아 북부) 리전과 us-east-2(오하이오) 리전에 배포되어 있고, 중앙 집중식 Ingress VPC는 us-east-1(버지니아 북부)에 있습니다. 트래픽 흐름은 시나리오 1에서 설명한 13단계 과정과 같으며, Ingress VPC와 Application VPC 간의 리전 간 라우팅은 AWS Cloud WAN의 글로벌 백본이 처리합니다. 코어 네트워크 정책과 세그먼트 구성은 시나리오 1과 동일합니다.

![us-east-1(버지니아 북부)의 Ingress VPC와 us-east-1 및 us-east-2(오하이오) 리전의 Application VPC가 Core Network Edge 두 개(CNE 1, CNE 2)로 연결된 AWS Cloud WAN 다중 리전 아키텍처 다이어그램. 각 VPC의 가용 영역별 방화벽, ALB, 워크로드, NLB, Cloud WAN 서브넷을 보여 주며, Cloud WAN 세그먼트(Ingress, Application)가 세그먼트 공유를 통해 리전 간 라우팅을 제공하고 모든 경로는 전파된 경로로 표시되어 있습니다.](https://d2908q01vomqb2.cloudfront.net/5b384ce32d8cdef02bc3a139d4cac0a22bb029e8/2026/04/11/Figure-4-Without-Description.drawio.png)
*그림 4: Ingress VPC와 Application VPC가 서로 다른 리전에 있는 구성*

## AWS Cloud WAN을 사용한 중앙 집중식 수신 검사와 송신 검사의 통합

강력한 네트워크 보안을 추구하는 조직은 양방향 트래픽 흐름에 대한 완전한 가시성과 통제가 필요합니다. 앞 섹션에서는 Network Firewall을 갖춘 전용 Ingress VPC를 사용한 중앙 집중식 수신 검사를 다뤘지만, 많은 고객은 AWS 환경을 떠나는 송신 트래픽도 검사하고 통제해야 합니다. AWS Cloud WAN은 송신 트래픽에는 [Service Insertion(서비스 삽입)](https://docs.aws.amazon.com/ko_kr/network-manager/latest/cloudwan/cloudwan-policy-service-insertion.html) 기능을 사용하고 수신 트래픽에는 기존 검사 방식을 지원하는 방식으로 이를 통합해, 일원화된 보안 아키텍처를 구성합니다.

### 통합 아키텍처 개요

그림 5는 두 가지 전문화된 방식을 통한 포괄적인 트래픽 검사를 보여 줍니다. 수신 트래픽의 경우, Network Firewall 엔드포인트를 갖춘 전용 Ingress VPC가 인터넷 게이트웨이로 들어오는 인터넷 트래픽을 검사한 뒤 AWS Cloud WAN 코어 네트워크를 통해 Application VPC로 라우팅합니다. 송신 트래픽의 경우, AWS Cloud WAN Service Insertion 기능이 [`send-to`](https://docs.aws.amazon.com/ko_kr/network-manager/latest/cloudwan/cloudwan-policy-service-insertion.html) 세그먼트 동작을 사용해 Application VPC의 아웃바운드 트래픽이 인터넷이나 온프레미스 대상에 도달하기 전에 중앙 검사 지점을 거치도록 자동으로 보냅니다.

!!! note "참고"
    Egress VPC(그림 5)에 표시된 GWLB 엔드포인트는 IPv4와 IPv6 트래픽 모두에 중앙 집중식 인터넷 송신을 제공합니다. IPv6 접두사는 할당된 VPC 안에서만 유효하므로, 인터넷으로 향하는 트래픽의 IPv6 주소는 반드시 중앙 집중식 Egress VPC에서 변환해야 합니다. 따라서 GWLB 뒤의 서드 파티 어플라이언스가 NAT66(상태 저장 IPv6-IPv6 네트워크 주소 변환) 또는 NPTv6(상태 비저장 일대일 IPv6 접두사 변환)을 지원해야 합니다. 이 글을 쓰는 시점에 Network Firewall은 NAT66/NPTv6을 지원하지 않습니다. 이 아키텍처는 글로벌 유니캐스트 주소(GUA), IPv6 고유 로컬 주소(ULA), 프라이빗 GUA IPv6 주소를 사용하는 리소스의 인터넷 송신을 지원합니다. 자세한 내용은 [Design and build IPv6 internet inspection architectures on AWS](https://aws.amazon.com/blogs/networking-and-content-delivery/design-and-build-ipv6-internet-inspection-architectures-on-aws/)를 참조하십시오.

![수신 트래픽 처리를 위한 Ingress VPC, 워크로드 호스팅을 위한 Application VPC, 아웃바운드 인터넷 트래픽 검사를 위한 Egress VPC 등 VPC 세 개를 사용해 중앙 집중식 인터넷 수신 검사와 송신 검사를 통합한 AWS Cloud WAN 아키텍처 다이어그램. 모든 VPC가 단일 Core Network Edge(CNE)로 연결되고, Cloud WAN이 Ingress, Application, Network Function Group 세그먼트를 통해 트래픽 흐름을 조율합니다. 세그먼트 공유 구성과, 인터넷 트래픽 검사를 위해 Egress VPC NFG로 send-to 삽입을 수행하는 세그먼트 동작 코드 조각이 포함되어 있습니다.](https://d2908q01vomqb2.cloudfront.net/5b384ce32d8cdef02bc3a139d4cac0a22bb029e8/2026/04/11/Figure5-without-description.drawio.png)
*그림 5: AWS Cloud WAN을 사용한 중앙 집중식 인터넷 수신 검사와 송신 검사의 통합 아키텍처*

이 솔루션은 양방향 트래픽에 단일 AWS Cloud WAN 코어 네트워크를 사용하고, 송신 검사에는 강화된 세그먼트 정책과 `send-to` 동작을 사용해 인프라 투자 효과를 극대화합니다. 통합 방식은 일원화된 관리 인터페이스를 통해 상당한 운영상 이점을 제공합니다. 네트워크 관리자는 일관된 AWS Cloud WAN 도구로 세그먼트 정책을 구성하고, 트래픽 흐름을 모니터링하고, 연결 문제를 해결할 수 있습니다. 이렇게 통합하면 별도의 네트워킹 인프라를 관리하는 복잡성이 사라지고, 조직의 모든 트래픽 흐름에 대한 중앙 가시성은 유지됩니다.

## 고려 사항

- **Service Insertion 범위와 아키텍처 계획:** AWS Cloud WAN Service Insertion은 [`send-via`](https://docs.aws.amazon.com/ko_kr/network-manager/latest/cloudwan/cloudwan-policy-service-insertion.html) 동작으로 중앙 집중식 East-West 트래픽 검사를, `send-to` 동작으로 중앙 집중식 인터넷 송신 트래픽 검사를 지원합니다. 인터넷 수신 시나리오에서는 계층형 검사 아키텍처를 구현할 수 있습니다. 먼저 전용 Ingress VPC에서 AWS Network Firewall(원래 클라이언트 IP 가시성을 유지) 같은 서비스로 1차 위협 필터링을 수행하고, 이어서 트래픽이 Ingress 세그먼트에서 Application 세그먼트로 라우팅될 때 East-West 세그먼트 분리 정책을 위해 선택적으로 Cloud WAN Service Insertion을 적용하는 방식입니다. 이 글에서는 Cloud WAN 라우팅 전에 VPC 경계에서 트래픽을 검사하는 단일 계층 수신 검사 방식을 보여 드립니다. 이 방식은 보안 태세를 유지하면서 이중 검사에 따른 부담을 피할 수 있습니다.
- 로드 밸런싱 고려 사항:
    - **VPC 간 로드 밸런싱:**
        - ALB를 대상으로 하는 NLB를 사용할 때는 두 로드 밸런서가 반드시 같은 VPC와 AWS 계정에 있어야 합니다. 이 [제한](https://docs.aws.amazon.com/ko_kr/elasticloadbalancing/latest/network/application-load-balancer-target.html) 때문에 Application VPC의 ALB를 Ingress VPC의 NLB 대상으로 구성할 수 없습니다. AWS Cloud WAN 아키텍처를 설계할 때 이 제약을 신중하게 고려하는 것이 좋습니다. 반면 NLB는 AZ별 고정 IP 주소를 지원하므로, Application VPC의 NLB를 Ingress VPC의 ALB 대상(IP 대상 사용)으로 구성할 수 있습니다.
        - AWS Cloud WAN은 IP 기반 라우팅이 필요하므로, ALB의 대상 그룹에는 NLB의 DNS 이름이 아니라 NLB의 프라이빗 IP 주소를 구성해야 합니다. 이 글에서는 경로 기반 라우팅과 SSL 종료 같은 계층 7 기능을 활용하기 위해 NLB 앞에 ALB를 둡니다. 사용 사례에 고정 IP가 필요한 순수 계층 4 로드 밸런싱만 필요하다면 NLB 앞에 NLB를 둘 수도 있습니다.
    - **클라이언트 IP 보존과 가시성:** Ingress VPC에 NLB를 배포하고 AWS Cloud WAN으로 연결된 다른 VPC에 대상을 등록한 경우에는 클라이언트 IP 보존을 활성화할 수 없습니다. 클라이언트 IP 보존을 사용하려면 대상이 로드 밸런서와 같은 VPC에 있거나 같은 리전의 피어링된 VPC에 있어야 하기 때문입니다. 이 구성에서는 NLB의 프라이빗 IP 주소가 대상으로 전달되는 트래픽의 소스 IP로 사용됩니다. ALB는 설계상 클라이언트 IP 데이터를 보존하지 않으며, 원래 클라이언트 IP는 IP 패킷 헤더 자체에 나타나지 않습니다. 원래 클라이언트 IP 데이터가 필요한 애플리케이션은 대칭 트래픽 아키텍처를 깨뜨리지 않고 X-Forwarded-For 헤더(ALB 사용 시)나 Proxy Protocol v2(NLB 사용 시)로 이 정보를 얻을 수 있습니다.
- **아키텍처 복잡성과 영향 범위:** 중앙 집중식 수신 검사를 구현하면 분산 모델보다 아키텍처가 더 복잡해집니다. 중앙 집중화로 영향 범위도 커집니다. 문제가 개별 애플리케이션 스택에 국한되지 않고, 중앙 방화벽 인프라의 잘못된 구성 하나가 여러 백엔드 애플리케이션에 동시에 영향을 줄 수 있습니다. 이러한 운영 위험을 중앙 집중식 보안 정책 관리의 이점과 비교해 보고, 견고한 변경 관리 프로세스, 네트워킹/클라우드 팀과 애플리케이션 팀 간의 긴밀한 협업 절차, 포괄적인 모니터링, 자동 롤백 기능을 갖추는 것을 고려하십시오.

## 결론

이 글에서는 AWS Cloud WAN 네트워킹 기능을 활용해 중앙 집중식 인터넷 수신 검사 패턴을 구현하는 방법을 보여 드렸습니다. 보안, 고가용성, 확장성에 대한 일반적인 엔터프라이즈 요구 사항을 해결하는 다양한 아키텍처 방식을 살펴보았습니다. AWS Cloud WAN을 Network Firewall이나 GWLB 같은 보완 서비스와 함께 사용하면, 글로벌 네트워크 인프라 전반에 일관된 보안 통제를 제공하는 견고하고 안전한 수신 아키텍처를 구축할 수 있습니다. 단일 리전 배포든 다중 리전 환경이든, 이 패턴을 활용하면 운영 효율성과 비용 효율성을 유지하면서 포괄적인 보안 조치를 구현할 수 있습니다. 시작하려면 [AWS Cloud WAN](https://docs.aws.amazon.com/ko_kr/network-manager/latest/cloudwan/what-is-cloudwan.html), [Network Firewall](https://docs.aws.amazon.com/ko_kr/network-firewall/latest/developerguide/what-is-aws-network-firewall.html), [GWLB](https://docs.aws.amazon.com/ko_kr/elasticloadbalancing/latest/gateway/introduction.html) 문서를 참조하십시오.

## 저자 소개

<div class="author-card" markdown>

![Mandar Alankar](https://d2908q01vomqb2.cloudfront.net/5b384ce32d8cdef02bc3a139d4cac0a22bb029e8/2025/04/10/mandara_new.png){ .off-glb width="125" height="125" }

<div class="author-card__body" markdown>

**Mandar Alankar**
{ .author-card__name }

Mandar Alankar는 AWS의 Senior Networking Solutions Architect입니다. 네트워킹 기술에 열정을 갖고 있으며, 혁신을 통해 고객의 복잡한 문제를 해결하는 일을 좋아합니다. University of Colorado Boulder에서 통신(Telecommunications) 석사 학위를 받았습니다. 시애틀에 살며 여행과 야외 활동을 즐깁니다.

</div>
</div>

<div class="author-card" markdown>

![Vihar Kodakandla](https://d2908q01vomqb2.cloudfront.net/5b384ce32d8cdef02bc3a139d4cac0a22bb029e8/2026/04/10/Adobe-Express-file-1.png){ .off-glb width="125" height="125" }

<div class="author-card__body" markdown>

**Vihar Kodakandla**
{ .author-card__name }

Vihar Kodakandla는 AWS의 Domain Specialist Engineer입니다. UOps 고객을 담당하는 엔지니어로서 고객 온보딩, 고객 상황 파악, Critical Workload Review를 통한 지속적이고 선제적인 메커니즘 제공에 집중하고 있습니다. 고객과 함께 복잡한 기술 문제를 해결하고, AWS 네트워킹 서비스 전반에서 복원력과 관찰성을 개선할 기회를 찾습니다.

</div>
</div>
