# 前言

最开始只了解到了齐次阵的三种外积, 这三个都是 SE(3) 群元素的矩阵表示.
我们要做位置编码, 只需要保持群关系即可, 所以一般的 SE(3) 表示其实都可以.
本文讨论 SE(3) 表示的一般形式, 然后限定其忠实, 不可分解.

然后又给出平移一阶表示的分类构造方法.

---
本来想着限定平移不超过一阶, 是为了不让它出现高阶项, 防止神经网络计算的时候出现数值问题.
但好像不一定有必要, 高阶的也许也能用.

可以用 tanh 限制一下平移的坐标范围, 这样所有阶数项 (包括一阶项和高阶项) 就都有界了.
而且因为不同的坐标尺度理论上可以吸收到神经网络参数中 (见 [[注意力位置编码 - 群论#群同构对 $ rho( Delta)$ 的增广与可吸收性|可吸收性]]), 所以用 tanh 限制坐标范围并不会对表现力产生影响 (不考虑 qk-norm, weight_decay, adam 优化动态的情况下).

加入高阶表示不一定就必然出现数值问题, 还是可以考虑的.

# 有限维 SE(3) 表示的一般形式

设 $V$ 是 $d\ge1$ 维实向量空间, $GL(V)$ 是其可逆线性变换群. 采用

$$
SE(3)=SO(3)\ltimes\mathbb R^3,\qquad
(R,t)(R',t')=(RR',t+Rt'),
$$

其中 $R\in SO(3)$ 是三维旋转矩阵, $t=(x,y,z)^{\mathsf T}\in\mathbb R^3$ 是平移向量. 以下表示均要求连续, 不限制平移项的次数.

**一般形式.** 任意有限维实连续表示 $\rho:SE(3)\to GL(V)$ 都唯一确定旋转表示 $D(R)=\rho(R,0)$ 和三个固定实矩阵 $N_x,N_y,N_z\in\mathbb R^{d\times d}$, 使得

$$
\boxed{
\rho(R,t)=\exp\!\bigl(N(t)\bigr)D(R),\qquad
N(t)=xN_x+yN_y+zN_z.
}
$$

其中 $N_i=\left.\frac{\partial}{\partial t_i}\rho(I_3,t)\right|_{t=0}$, 三个矩阵满足

$$
\boxed{
\begin{aligned}
N_iN_j&=N_jN_i,
&&i,j\in\{x,y,z\},\\
N(Rt)&=D(R)N(t)D(R)^{-1},
&&R\in SO(3),\ t\in\mathbb R^3.
\end{aligned}
}
$$

反过来, 任取连续表示 $D:SO(3)\to GL(V)$ 及满足这两个条件的三个实矩阵, 上式就构成一个 $SE(3)$ 表示. 交换性对应平移的加法, 旋转兼容性对应群乘法中的 $Rt'$. 指数形式来自李群同态与指数映射的相容性, 参见 [Etingof, *Lie Groups and Lie Algebras I*, Theorem 5.16(iii)](https://math.mit.edu/~etingof/lnlg.pdf#page=37).

由于 $SO(3)$ 紧, 旋转部分可选基写成

$$
D(R)=\operatorname{diag}\!\left(
D^{(\ell_1)}(R),\ldots,D^{(\ell_k)}(R)
\right),\qquad
d=\sum_{j=1}^{k}(2\ell_j+1),
$$

其中 $D^{(\ell)}(R)$ 是实基下 $2\ell+1$ 维的不可约 Wigner-$D$ 表示, $\ell_j$ 为非负整数, 可以重复. 完全可约性参见 [Etingof, *Representations of Compact Lie Groups*, Corollary 35.2](https://ocw.mit.edu/courses/18-755-lie-groups-and-lie-algebras-ii-spring-2024/mit18_755_s24_lec09.pdf#page=1).

上述条件还自动保证 $N(t)^d=0$. 因此矩阵指数实际为有限次多项式:

$$
\boxed{
\rho(R,t)=
\left(\sum_{r=0}^{d-1}\frac{N(t)^r}{r!}\right)D(R).
}
$$

这一幂零性是有限维李代数表示理论在 $\mathfrak{se}(3)$ 上的推论: 平移在每个不可约组成因子上作用为零, 因而在整个表示中以幂零矩阵作用. 相关一般结论见 [Moreau, *Representation Theory of Lie Algebras*, Exercise 4.16 及其后说明](https://www.imo.universite-paris-saclay.fr/~anne.moreau/M2-RepTh2025.pdf#page=32). 所有高阶平移项均由 $N_x,N_y,N_z$ 的乘积确定.

两组数据给出等价表示, 当且仅当存在同一个固定 $B\in GL(d,\mathbb R)$, 使

$$
\widetilde D(R)=BD(R)B^{-1},\qquad
\widetilde N_i=BN_iB^{-1}.
$$

因此, 对满足上述条件的数据按这个换基关系取商, 就得到所有有限维实连续表示的等价类, 不重不漏.

**添加忠实条件.** 表示忠实, 即只有单位群元素被映为单位矩阵, 当且仅当

$$
\boxed{N\not\equiv0,}
$$

也就是 $N_x,N_y,N_z$ 至少一个非零. 因为三维标准旋转表示不可约, 非零且旋转兼容的线性映射 $N$ 必然单射. 若 $\rho(R,t)=I_d$, 则 $N(Ru)=N(u)$ 对所有 $u$ 成立, 从而 $R=I_3$; 再由幂零矩阵的指数性质得到 $N(t)=0$, 故 $t=0$.

**添加不可分解条件.** 表示不可分解, 当且仅当 $D(R)$ 与 $N_x,N_y,N_z$ 不能通过同一个固定换基同时分成两个非零维数的对角块. 等价地, 满足

$$
E^2=E,\qquad
ED(R)=D(R)E\quad(\forall R),\qquad
EN_i=N_iE\quad(i=x,y,z)
$$

的实矩阵 $E$ 只有

$$
\boxed{E=0\quad\text{或}\quad E=I_d.}
$$

这是因为任何其他这样的投影 $E$ 都给出不变直和 $V=\operatorname{Im}E\oplus\ker E$; 反之, 不变直和也会给出这样的投影.

# 平移一阶有限维实忠实不可分解 SE(3) 表示

本节完整陈述构造与分类定理, 暂不包含证明. 全部使用实数和列向量, 表示的等价均指与群元素无关的固定换基.

## 1. 群、表示与限定条件

三维旋转群为

$$
SO(3)=\{R\in\mathbb R^{3\times3}:R^{\mathsf T}R=I_3,\ \det R=1\}.
$$

其中 $R^{\mathsf T}$ 是转置, $I_3$ 是三维单位矩阵, $\det$ 是行列式. 三维刚体运动群 $SE(3)$ 的元素写成 $(R,t)$, 其中 $R\in SO(3)$, $t\in\mathbb R^3$, 对空间点 $x$ 的作用为 $x\mapsto Rx+t$. 群乘法约定为

$$
(R_1,t_1)(R_2,t_2)=(R_1R_2,\ t_1+R_1t_2).
$$

右侧变换先作用, 单位元素为 $(I_3,0)$.

设 $V$ 是维数为 $d$ 的实向量空间, $0<d<\infty$. $GL(V)$ 表示 $V$ 上所有可逆线性变换组成的群. 选定基后, 它们就是可逆的 $d\times d$ 实矩阵. 本文研究连续映射

$$
\rho:SE(3)\longrightarrow GL(V),
$$

要求它满足以下条件.

- **表示**: $\rho(g_1g_2)=\rho(g_1)\rho(g_2)$, 且 $\rho(I_3,0)=I_V$. 这里 $g_1,g_2$ 是任意群元素, $I_V$ 是 $V$ 上的恒等变换. 连续指矩阵元素随 $(R,t)$ 连续变化.
- **忠实**: 不同群元素对应不同矩阵. 等价地, $\rho(R,t)=I_V$ 仅当 $R=I_3$ 且 $t=0$.
- **不可分解**: 不存在 $V=W_1\oplus W_2$, 使得 $W_1,W_2$ 都非零, 且都在所有 $\rho(g)$ 作用下保持不变. 直和 $\oplus$ 表示每个向量能唯一写成两个子空间中向量之和. 子空间 $W$ 保持不变, 指 $\rho(g)W\subseteq W$ 对所有 $g$ 成立. 因而不可分解等价于不能通过一次固定换基, 把所有表示矩阵同时化成两个非空对角块.
- **对平移至多一阶**: 存在三个固定线性变换 $P_1,P_2,P_3:V\to V$, 使得对每个 $t=(t_1,t_2,t_3)^{\mathsf T}$ 都有

$$
\rho(I_3,t)=I_V+P(t),\qquad
P(t)=t_1P_1+t_2P_2+t_3P_3.
$$

最后一个条件是对全部平移精确成立的公式, 并非小平移处的近似. 由于 $(R,t)=(I_3,t)(R,0)$, 它也保证固定 $R$ 时 $\rho(R,t)$ 对 $t$ 至多一阶.

注意, **不可约**要求没有任何非零真不变子空间, 条件更强. 不可分解允许存在不变子空间, 只要求它不能与另一个不变子空间组成整个空间的直和.

## 2. 固定的旋转模块与平移耦合

对每个非负整数 $\ell=0,1,2,\ldots$, 固定一个 $SO(3)$ 的实不可约表示

$$
D^{(\ell)}:SO(3)\longrightarrow GL(V_\ell),
\qquad \dim V_\ell=2\ell+1.
$$

不可约在这里指 $V_\ell$ 内没有非零真子空间能在全部旋转下保持不变. $\ell$ 是表示的阶数. 这些表示包含全部有限维实不可约旋转表示, 每一阶在固定换基意义下唯一. 选定实基后, $D^{(\ell)}(R)$ 就是实基下的 Wigner-$D$ 矩阵. 特别地,

$$
V_0=\mathbb R,\quad D^{(0)}(R)=1;
\qquad
V_1=\mathbb R^3,\quad D^{(1)}(R)=R.
$$

若需要一个具体的高阶模型, 可以令 $V_\ell$ 为三元实齐次调和多项式组成的空间. 即其元素是多项式 $p(x_1,x_2,x_3)$, 满足

$$
p(\lambda x)=\lambda^\ell p(x),\qquad
\frac{\partial^2p}{\partial x_1^2}
+\frac{\partial^2p}{\partial x_2^2}
+\frac{\partial^2p}{\partial x_3^2}=0,
\qquad
\bigl(D^{(\ell)}(R)p\bigr)(x)=p(R^{-1}x).
$$

第一式对所有实数 $\lambda$ 成立, 表示每项的总次数为 $\ell$; 第二式就是这里“调和”的含义. 当 $\ell=1$ 时, 将 $p(x)=v^{\mathsf T}x$ 与其系数向量 $v$ 对应, 就得到 $D^{(1)}(R)v=Rv$.

对每对非负整数 $(a,b)$, 考虑依赖平移的线性映射 $V_b\to V_a$. 只有满足

$$
\boxed{|1-b|\le a\le b+1}
$$

时, 才存在非零映射 $C^{\mathrm{CG}}_{ab}(t):V_b\to V_a$, 同时满足

$$
C^{\mathrm{CG}}_{ab}(\alpha t+\beta u)
=\alpha C^{\mathrm{CG}}_{ab}(t)+\beta C^{\mathrm{CG}}_{ab}(u),
$$

$$
C^{\mathrm{CG}}_{ab}(Rt)
=D^{(a)}(R)C^{\mathrm{CG}}_{ab}(t)D^{(b)}(R)^{-1}.
$$

这里 $t,u\in\mathbb R^3$, $\alpha,\beta\in\mathbb R$. 第一式表示对平移线性; 第二式称为旋转等变性, 表示同时旋转平移向量和输入后, 输出也按其对应的旋转表示变换.

每对允许的 $(a,b)$, 这样的映射在乘以非零实常数的意义下唯一. **为每对允许的 $(a,b)$ 预先固定其中一个非零映射**, 记作 $C^{\mathrm{CG}}_{ab}$. 上标 CG 指 Clebsch–Gordan 耦合. 不允许的 $(a,b)$ 统一令 $C^{\mathrm{CG}}_{ab}=0$.

允许条件具体为: $b=0$ 时仅 $a=1$; $b\ge1$ 时 $a=b-1,b,b+1$. 它来自旋转表示的 Clebsch–Gordan 分解

$$
V_1\otimes V_b\cong\bigoplus_{a=|1-b|}^{b+1}V_a,
$$

其中每个 $V_a$ 恰出现一次. $\otimes$ 是张量积, 在此把平移输入与 $V_b$ 输入配对, 使双线性耦合可写成一个线性映射; $\cong$ 表示两边的旋转作用通过可逆线性变换对应. 此分解的标准背景见 [Alvarado, *Group Theoretical Aspects of Quantum Mechanics*, Theorem 5.1](https://www.physik.uni-leipzig.de/~rudolph/qm/qmgr.pdf#page=62).

> [!note] 允许条件
> $a, b$ 相差不超过 1, 且不同时为 0.

## 3. 定理: 一般构造与不重不漏分类

**满足第 1 节全部条件的表示, 恰好是以下构造所得表示及其固定换基. 构造数据按下述等价关系取等价类后, 与这些表示的等价类一一对应.**

### 构造数据

选择两组非负整数 $\{m_a\}_{a\ge0}$ 和 $\{n_b\}_{b\ge0}$, 其中只有有限多个非零. 令

$$
M_a=\mathbb R^{m_a},\qquad N_b=\mathbb R^{n_b},
$$

$$
T=\bigoplus_{a\ge0}(M_a\otimes V_a),\qquad
S=\bigoplus_{b\ge0}(N_b\otimes V_b),\qquad
V=T\oplus S.
$$

$m_a$ 是 $T$ 中第 $a$ 阶旋转表示的副本数, $n_b$ 是 $S$ 中第 $b$ 阶旋转表示的副本数. $M_a,N_b$ 称为重数空间, 用来标记和混合同阶副本, 旋转在这些空间上作用为恒等变换. 因此 $M_a\otimes V_a$ 可以直接理解为 $m_a$ 份 $V_a$. 维数为零的项省略.

对每对允许的 $(a,b)$, 选择一个实矩阵

$$
A_{ab}:N_b\longrightarrow M_a,
\qquad A_{ab}\in\mathbb R^{m_a\times n_b}.
$$

不允许的 $(a,b)$ 令 $A_{ab}=0$. 这些数据须满足两个条件:

**条件一: 至少一个 $A_{ab}$ 非零.**

**条件二: 整组 $A_{ab}$ 不能同时拆成两个非零部分.** 精确地说, 不存在对子空间的选择

$$
M_a=M_a^{(1)}\oplus M_a^{(2)},\qquad
N_b=N_b^{(1)}\oplus N_b^{(2)},
$$

使得全部 $(a,b)$ 和 $r\in\{1,2\}$ 都满足

$$
A_{ab}\bigl(N_b^{(r)}\bigr)\subseteq M_a^{(r)},
$$

并且两个部分都非零, 即分别满足

$$
\sum_a\dim M_a^{(r)}+\sum_b\dim N_b^{(r)}>0,
\qquad r=1,2.
$$

这里单个子空间允许为零, 但每一整部分必须至少包含一个非零子空间. 这要求检查所有可能的同阶副本换基与分组; 仅检查当前非零耦合画出的图是否连通, 一般不足以判定此条件.

### 表示矩阵

定义两个旋转矩阵

$$
D_T(R)=\bigoplus_{a\ge0}\bigl(I_{m_a}\otimes D^{(a)}(R)\bigr),
\qquad
D_S(R)=\bigoplus_{b\ge0}\bigl(I_{n_b}\otimes D^{(b)}(R)\bigr).
$$

$I_k$ 表示 $k\times k$ 单位矩阵, 此处的 $\bigoplus$ 表示沿主对角线放置各个矩阵块. 矩阵的 $\otimes$ 是 Kronecker 积: 对矩阵 $A$ 和 $B$, $A\otimes B$ 的第 $(i,j)$ 个块为 $A_{ij}B$.

定义 $C(t):S\to T$ 为如下分块矩阵:

$$
\boxed{[C(t)]_{ab}=A_{ab}\otimes C^{\mathrm{CG}}_{ab}(t).}
$$

这里 $a$ 指目标空间 $M_a\otimes V_a$ 所在的行块, $b$ 指来源空间 $N_b\otimes V_b$ 所在的列块. 因而 $[C(t)]_{ab}$ 的尺寸为 $m_a(2a+1)\times n_b(2b+1)$. 各个耦合填入同一个矩阵对应的块, 可以共享来源或目标.

则所求表示为

$$
\boxed{
\rho_A(R,t)=
\begin{pmatrix}
D_T(R)&C(t)D_S(R)\\
0&D_S(R)
\end{pmatrix}.
}
$$

下标 $A$ 表示它由整组耦合矩阵 $\{A_{ab}\}$ 决定, 左下角 $0$ 是从 $T$ 到 $S$ 的零映射. 对 $v=(v_T,v_S)\in T\oplus S$, 其作用具体为

$$
\rho_A(R,t)(v_T,v_S)
=\bigl(D_T(R)v_T+C(t)D_S(R)v_S,\ D_S(R)v_S\bigr).
$$

表示维数为

$$
d=\sum_a m_a(2a+1)+\sum_b n_b(2b+1).
$$

### 充要性与空间的含义

对任意上述重数和耦合矩阵, 即使尚未施加条件一、二, 该公式也给出一个有限维实连续表示, 且平移至多一阶. 在这个构造中,

$$
\rho_A\text{ 忠实}\quad\Longleftrightarrow\quad
C\not\equiv0\quad\Longleftrightarrow\quad
\text{至少一个 }A_{ab}\ne0.
$$

对满足条件一的数据, $\rho_A$ 不可分解当且仅当条件二成立. 因而条件一、二恰好筛出所要求的忠实不可分解表示.

反过来, 任意满足第 1 节条件的表示, 都能通过固定换基写成上述形式, 且所得数据满足条件一、二.

在这些忠实不可分解表示中, 目标空间 $T$ 还有不依赖换基选择的含义:

$$
\boxed{
T=\bigcap_{t\in\mathbb R^3}\ker P(t)
=\operatorname{span}\{P(t)v:t\in\mathbb R^3,\ v\in V\}.
}
$$

这里 $P(t)=\rho_A(I_3,t)-I_V$, $\ker P(t)$ 是被 $P(t)$ 映到零的向量集合, $\operatorname{span}$ 是括号内所有向量的有限线性组合组成的空间. 第一项说明 $T$ 恰是所有纯平移都保持不动的向量组成的空间; 第二项说明它也由所有平移造成的向量增量张成.

$S$ 可以选为 $T$ 的旋转不变补空间, 即 $V=T\oplus S$ 且 $S$ 在全部旋转下保持不变. $S$ 的具体选择可以不同, 不会额外增加表示的等价类. 对应地, 满足条件一、二的数据自动满足

$$
\bigcap_{t\in\mathbb R^3}\ker C(t)=\{0\},\qquad
\operatorname{span}\{C(t)s:t\in\mathbb R^3,\ s\in S\}=T.
$$

这些是结论, 无须在条件一、二之外另加限制.

### 等价关系与“不重”的含义

两个表示 $\rho:SE(3)\to GL(V)$ 和 $\widetilde\rho:SE(3)\to GL(\widetilde V)$ 等价, 指存在固定可逆线性映射 $Q:V\to\widetilde V$, 使得

$$
\widetilde\rho(R,t)=Q\rho(R,t)Q^{-1}
\qquad\text{对所有 }(R,t)\in SE(3)\text{ 成立}.
$$

$Q$ 不得依赖 $R,t$, 比较时也固定同一个群元素 $(R,t)$.

固定第 2 节的实基和 CG 映射后, 两组满足条件一、二的数据 $(m_a,n_b,A_{ab})$ 与 $(\widetilde m_a,\widetilde n_b,\widetilde A_{ab})$ 给出等价表示, **当且仅当**

$$
\widetilde m_a=m_a\quad\text{对所有 }a,\qquad
\widetilde n_b=n_b\quad\text{对所有 }b,
$$

且存在各重数空间上的可逆实矩阵

$$
U_a\in GL(M_a),\qquad W_b\in GL(N_b),
$$

使所有允许的 $(a,b)$ 同时满足

$$
\boxed{\widetilde A_{ab}=U_aA_{ab}W_b^{-1}.}
$$

$U_a$ 混合目标端同阶副本, $W_b$ 混合来源端同阶副本. 同一个重数空间参与的所有耦合必须使用同一个换基矩阵.

因此, “不重不漏”精确地指: **所有满足条件一、二的构造数据, 按上述换基关系归为等价类后, 与全部有限维实连续、忠实、不可分解、平移至多一阶的 $SE(3)$ 表示的等价类一一对应.** 该陈述给出了完整的等价关系, 并未额外指定每个等价类的唯一标准矩阵.

CG 映射预先固定的非零归一化不影响这项分类. 若将某个 $C^{\mathrm{CG}}_{ab}$ 改为 $c_{ab}C^{\mathrm{CG}}_{ab}$, 其中 $c_{ab}\in\mathbb R$ 且 $c_{ab}\ne0$, 同时将 $A_{ab}$ 改为 $c_{ab}^{-1}A_{ab}$ 即保持整个表示矩阵不变.

# 平移一阶的 SE(3) 表示: 构造与分类定理

全文在实数域上讨论有限维连续表示, 采用列向量约定. 群乘法为

$$
(R,t)(R',t')=(RR',t+Rt').
$$

表示的等价指固定换基 $\widetilde\rho(g)=Q\rho(g)Q^{-1}$, 其中 $Q$ 不依赖群元素 $g$.

## 定理

固定 $SO(3)$ 的第 $\ell$ 阶实不可约表示 $(V_\ell,D^{(\ell)})$, 其中 $\ell\ge0$, $\dim V_\ell=2\ell+1$, $V_1=\mathbb R^3$, $D^{(1)}(R)=R$.

对每对满足

$$
|a-b|\le1,\qquad a+b\ge1
\tag{1}
$$

的非负整数 $(a,b)$, 固定一个非零 CG 耦合 $C^{\mathrm{CG}}_{ab}(t):V_b\to V_a$, 它对 $t$ 线性并满足

$$
C^{\mathrm{CG}}_{ab}(Rt)
=D^{(a)}(R)C^{\mathrm{CG}}_{ab}(t)D^{(b)}(R)^{-1}.
\tag{2}
$$

这样的耦合在非零实常数倍意义下唯一. 不满足 (1) 的耦合取零.

**所有有限维实连续、忠实、不可分解且对平移至多一阶的 $SE(3)$ 表示, 恰由以下数据和公式给出, 并按下述关系分类.**

选取仅有限项非零的非负整数 $m_a,n_b$, 令

$$
M_a=\mathbb R^{m_a},\quad N_b=\mathbb R^{n_b},\qquad
T=\bigoplus_a M_a\otimes V_a,\quad
S=\bigoplus_b N_b\otimes V_b.
$$

对允许的 $(a,b)$ 选择实矩阵 $A_{ab}:N_b\to M_a$, 对其余 $(a,b)$ 取零. 要求:

1. 至少一个 $A_{ab}\ne0$.
2. 对任意满足

$$
E_a^2=E_a,\qquad F_b^2=F_b,\qquad
E_aA_{ab}=A_{ab}F_b\quad\text{对所有 }a,b
\tag{3}
$$

的矩阵 $E_a\in\operatorname{End}(M_a)$, $F_b\in\operatorname{End}(N_b)$, 必须或者全部为零, 或者全部为各自空间的恒等映射. 这里 $\operatorname{End}$ 表示线性自映射; $E^2=E$ 表示投影, 不要求正交. 条件 (3) 用于排除整组耦合同时拆成两个非零直和部分的可能性.

定义

$$
D_T(R)=\bigoplus_a I_{m_a}\otimes D^{(a)}(R),\qquad
D_S(R)=\bigoplus_b I_{n_b}\otimes D^{(b)}(R),
$$

$$
[C(t)]_{ab}=A_{ab}\otimes C^{\mathrm{CG}}_{ab}(t),
\qquad C(t):S\to T.
$$

这里 $[C(t)]_{ab}$ 是第 $a$ 个行块、第 $b$ 个列块. 所求表示为

$$
\boxed{
\rho_A(R,t)=
\begin{pmatrix}
D_T(R)&C(t)D_S(R)\\
0&D_S(R)
\end{pmatrix},
\qquad
\dim V=\sum_a m_a(2a+1)+\sum_b n_b(2b+1).
}
\tag{4}
$$

“平移至多一阶”精确指 $\rho(I_3,t)=I+P(t)$, 其中 $P$ 对 $t$ 线性. “不可分解”指不存在两个非零 $SE(3)$ 不变子空间组成的直和分解.

两组满足条件的数据给出等价表示, **当且仅当**各阶重数相同, 且存在 $U_a\in GL(M_a)$, $W_b\in GL(N_b)$, 使

$$
\boxed{\widetilde A_{ab}=U_aA_{ab}W_b^{-1}\quad\text{对所有 }a,b.}
\tag{5}
$$

因此, 构造数据按 (5) 取等价类, 与所求表示的等价类一一对应. 这里给出完整的等价关系, 不额外要求选出每个等价类的唯一标准矩阵.

## 引用的标准结果

以下结果作为已知定理使用, 其余部分在后文证明.

- **紧群完全可约性**: 有限维连续旋转表示完全可约, 每个旋转不变子空间都有旋转不变补空间. 见 Etingof, *Representations of Compact Lie Groups*, Proposition 35.1 与 Corollary 35.2. 原文使用复数, 将平均 Hermitian 内积改为平均实内积即可得到实数版本. [MIT 讲义, 第 1 页](https://ocw.mit.edu/courses/18-755-lie-groups-and-lie-algebras-ii-spring-2024/mit18_755_s24_lec09.pdf#page=1).
- **旋转表示分类与 Schur 引理**: 实不可约旋转表示恰为上述 $V_\ell$, 且

$$
\operatorname{Hom}_{SO(3)}(V_b,V_a)=
\begin{cases}
\mathbb R I_{V_a},&a=b,\\
0,&a\ne b.
\end{cases}
\tag{6}
$$

这里 $\operatorname{Hom}_{SO(3)}$ 表示与旋转作用相容的线性映射. 复表示分类见 Alvarado, *Group Theoretical Aspects of Quantum Mechanics*, Theorems 4.1–4.3; Schur 引理见 Theorems 2.5–2.6. [第 4 章](https://www.physik.uni-leipzig.de/~rudolph/qm/qmgr.pdf#page=53), [Schur 引理](https://www.physik.uni-leipzig.de/~rudolph/qm/qmgr.pdf#page=30). 这些整数阶表示均有实球谐函数模型, 其实形式的复化仍不可约, 从而 (6) 在实数域成立. 球谐模型见 Etingof, *The Hydrogen Atom, I*, §38.1, [第 2–3 页](https://ocw.mit.edu/courses/18-755-lie-groups-and-lie-algebras-ii-spring-2024/mit18_755_s24_lec12.pdf#page=2). 此处没有对一般实表示直接套用复数版 Schur 引理.
- **Clebsch–Gordan 分解**:

$$
V_1\otimes V_b\cong\bigoplus_{a=|1-b|}^{b+1}V_a,
\tag{7}
$$

每个分量出现一次. 见 Alvarado, Theorem 5.1, [第 59 页, PDF 第 63 页](https://www.physik.uni-leipzig.de/~rudolph/qm/qmgr.pdf#page=63). 结合上述实形式与 (6), 得到实 CG 耦合的存在性和常数倍唯一性.

## 证明

### 1. 平移一次性给出两层分块形式

令 $D(R)=\rho(R,0)$, $\rho(I_3,t)=I+P(t)$. 由平移群乘法和 $P$ 的线性性,

$$
(I+P(t))(I+P(u))=I+P(t+u)
\quad\Longrightarrow\quad P(t)P(u)=0.
\tag{8}
$$

由 $(R,0)(I_3,t)(R,0)^{-1}=(I_3,Rt)$,

$$
P(Rt)=D(R)P(t)D(R)^{-1}.
\tag{9}
$$

因此 $T:=\bigcap_t\ker P(t)$ 旋转不变, 且 (8) 保证 $\operatorname{Im}P(t)\subseteq T$. 由完全可约性选取旋转不变补空间 $S$, 得

$$
V=T\oplus S,\qquad
D(R)=\begin{pmatrix}D_T(R)&0\\0&D_S(R)\end{pmatrix},\qquad
P(t)=\begin{pmatrix}0&C(t)\\0&0\end{pmatrix}.
$$

于是 (9) 等价于 $C(Rt)=D_T(R)C(t)D_S(R)^{-1}$, 而

$$
\rho(R,t)=(I+P(t))D(R)
$$

正是 (4).

### 2. CG 分解给出全部耦合参数

按旋转不可约表示分解 $T,S$, 得到定理中的重数空间. 线性且旋转等变的 $C(t)$ 等价于等变线性映射

$$
\widehat C:V_1\otimes S\to T,\qquad
\widehat C(t\otimes s)=C(t)s.
$$

由 (6)–(7),

$$
\dim_{\mathbb R}\operatorname{Hom}_{SO(3)}(V_1\otimes V_b,V_a)
=\begin{cases}1,&|a-b|\le1,\ a+b\ge1,\\0,&\text{其他情况}.\end{cases}
$$

逐个副本应用此结论, 即得到且唯一得到

$$
[C(t)]_{ab}=A_{ab}\otimes C^{\mathrm{CG}}_{ab}(t).
$$

这证明一般形式没有遗漏, 也证明允许条件和固定耦合的唯一性.

反过来, 任意这样的 $A$ 都使 (8)–(9) 成立. 直接计算

$$
\begin{aligned}
\rho_A(R,t)\rho_A(R',t')
&=(I+P(t))(I+P(Rt'))D(RR')\\
&=(I+P(t+Rt'))D(RR')\\
&=\rho_A(RR',t+Rt').
\end{aligned}
$$

且 $(I+P(t))^{-1}=I-P(t)$. 因此 (4) 确实是连续可逆的群表示, 平移至多一阶.

### 3. 忠实当且仅当 $C\not\equiv0$

若 $C=0$, 全部平移都映为单位矩阵, 表示不忠实.

若 $C\ne0$, 则线性映射 $t\mapsto C(t)$ 的核是标准旋转表示 $V_1$ 的不变子空间. 由 $V_1$ 不可约, 此映射单射.

若 $\rho_A(R,t)=I$, 对角块给出 $D_T(R)=I$, $D_S(R)=I$, 非对角块给出 $C(t)=0$, 故 $t=0$. 再由等变性, 对任意 $u$ 有

$$
C(Ru)=D_T(R)C(u)D_S(R)^{-1}=C(u).
$$

单射性推出 $Ru=u$ 对所有 $u$ 成立, 故 $R=I_3$. 因而表示忠实, 无须另引高阶旋转表示忠实性的结论.

### 4. 条件 (3) 恰好刻画不可分解性

先注意: 表示可分解当且仅当存在与全部表示矩阵交换的投影 $E$, 满足 $E^2=E$ 且 $E\ne0,I$. 两个不变直和分量就是 $\operatorname{Im}E$ 和 $\ker E$.

如果存在 (3) 中非平凡的一组投影, 则

$$
E=\begin{pmatrix}
\bigoplus_a E_a\otimes I_{V_a}&0\\
0&\bigoplus_b F_b\otimes I_{V_b}
\end{pmatrix}
$$

是与所有旋转、平移交换的非平凡投影, 因而 $\rho_A$ 可分解.

反之, 假设 $C\ne0$ 且条件 (3) 只允许全零、全恒等两种解. 令 $K=\bigcap_t\ker C(t)\subseteq S$. 它旋转不变, 可取旋转等变投影 $F:S\to K$. 由 (6), $F=\bigoplus_b F_b\otimes I_{V_b}$; 又由 $C(t)F=0$, 得 $A_{ab}F_b=0$. 取全部 $E_a=0$, 条件 (3) 迫使 $F=0$. 故

$$
K=0,\qquad \bigcap_t\ker P(t)=T.
\tag{10}
$$

现在任取与表示交换的投影 $E$. 因为它保持 (10) 中的内在子空间 $T$, 必有

$$
E=\begin{pmatrix}E_T&B\\0&E_S\end{pmatrix}.
$$

与旋转交换及 $E^2=E$ 给出

$$
E_T=\bigoplus_a E_a\otimes I_{V_a},\qquad
E_S=\bigoplus_b F_b\otimes I_{V_b},\qquad
E_a^2=E_a,\quad F_b^2=F_b.
$$

与平移交换给出 $E_TC(t)=C(t)E_S$, 即 $E_aA_{ab}=A_{ab}F_b$. 因而两个对角块或者同时为零, 或者同时为恒等. 再由 $E^2=E$, 两种情况均迫使 $B=0$. 所以 $E=0$ 或 $I$, 表示不可分解.

### 5. 任意表示等价恰好对应 (5)

由 (10), 对满足定理条件的表示, $T$ 等于全部平移增量映射的公共核, 因此任何等价映射 $Q$ 都将 $T$ 映到 $\widetilde T$. 相对于两个构造的分解, 必有

$$
Q=\begin{pmatrix}U&B\\0&W\end{pmatrix},
$$

其中 $U,W$ 可逆. 由 $Q$ 与旋转作用相容、旋转分解的唯一性及 (6), 两组重数相同, 且

$$
U=\bigoplus_a U_a\otimes I_{V_a},\qquad
W=\bigoplus_b W_b\otimes I_{V_b}.
$$

由 $QP(t)=\widetilde P(t)Q$ 得

$$
UC(t)=\widetilde C(t)W
\quad\Longleftrightarrow\quad
U_aA_{ab}=\widetilde A_{ab}W_b,
$$

即 (5). 右上角 $B$ 不进入这个等式, 因而改变补空间不会产生额外的数据等价关系.

反过来, 若 (5) 成立, 取 $Q=\operatorname{diag}(U,W)$ 即得到表示等价. 结合前四步, 构造的充要性与等价类的一一对应均得证. $\square$

# 高阶平移的简单构造: 对称幂表示 `Sym^k(H)`

## 定义与基本性质

令标准齐次表示为

$$
H(R,t) =
\begin{pmatrix}
R & t \\
0 & 1
\end{pmatrix},
\qquad (R,t) \in SE(3).
$$

对任意整数 $k \ge 1$, 定义其 $k$ 阶对称幂表示

$$
\boxed{
\rho_k(R,t) = \operatorname{Sym}^k(H(R,t)).
}
\tag{1}
$$

这里 $\operatorname{Sym}^k(H)$ 表示 $H$ 在 $k$ 阶对称张量空间
$\operatorname{Sym}^k(\mathbb R^4)$ 上诱导的线性作用. 若 $\odot$
表示对称张量积, 则

$$
\begin{aligned}
&\operatorname{Sym}^k(H)
(v_1 \odot \cdots \odot v_k) \\
&\qquad = Hv_1 \odot \cdots \odot Hv_k.
\end{aligned}
$$

由于对称幂保持矩阵乘法关系,

$$
\operatorname{Sym}^k(H_1H_2)
=
\operatorname{Sym}^k(H_1)
\operatorname{Sym}^k(H_2),
$$

故 $\rho_k$ 自动满足 $SE(3)$ 群表示的乘法关系, 无须额外求解一般形式中的
$N_x, N_y, N_z$.

其表示维度为

$$
\boxed{
d_k = \dim \operatorname{Sym}^k(\mathbb R^4)
= \binom{k+3}{3}.
}
\tag{2}
$$

| $k$ | 表示维度 | 平移最高次数 |
| --- | ---- | ------ |
| 1   | 4    | 1      |
| 2   | 10   | 2      |
| 3   | 20   | 3      |
| 4   | 35   | 4      |

对所有 $k \ge 1$, 该表示均为忠实、不可分解的有限维实连续表示.

## 平移高阶项的来源

将齐次矩阵分解为

$$
H(R,t) = \exp(X(t))D_0(R),
$$

其中

$$
X(t) =
\begin{pmatrix}
0_{3 \times 3} & t \\
0 & 0
\end{pmatrix},
\qquad
D_0(R) =
\begin{pmatrix}
R & 0 \\
0 & 1
\end{pmatrix}.
$$

由于 $X(t)^2 = 0$, 有 $\exp(X(t)) = I_4 + X(t)$.

在 $k$ 阶对称张量空间上, 定义诱导的平移生成元

$$
\boxed{
N_k(t) =
\left.
\sum_{j=1}^{k}
I_4^{\otimes(j-1)}
\otimes X(t)
\otimes I_4^{\otimes(k-j)}
\right|_{\operatorname{Sym}^k(\mathbb R^4)}.
}
\tag{3}
$$

其中 $I_4$ 为四维单位矩阵,
右侧表示将张量空间上的算子限制到对称张量子空间. 定义旋转部分

$$
D_k(R) = \operatorname{Sym}^k(D_0(R)).
$$

于是

$$
\boxed{
\rho_k(R,t) = \exp(N_k(t))D_k(R).
}
\tag{4}
$$

注意, $N_k(t)$ 本身仍然关于 $t$ 线性. 高阶平移项来自矩阵指数,
而不是直接在生成元中加入 $t_x^2, t_xt_y$ 等非线性项.

由于 $X(t)$ 只会将齐次坐标方向转换为空间方向, 在 $k$ 阶对称张量空间上,
最多只能连续进行 $k$ 次这样的转换. 因此

$$
N_k(t)^{k+1} = 0,
$$

矩阵指数严格截断为有限次多项式:

$$
\boxed{
\rho_k(R,t) =
\left(
\sum_{r=0}^{k}\frac{N_k(t)^r}{r!}
\right)D_k(R).
}
\tag{5}
$$

这就以一个整数超参数 $k$ 控制平移的最高次数,
同时自动保证群表示所要求的耦合关系.

## 矩阵结构与低阶嵌套

取四维空间的基底 $e_1, e_2, e_3, e_4$, 其中前三个方向为空间坐标,
第四个方向为齐次坐标.

将对称张量基底按照空间向量因子的数量分组:

$$
\operatorname{Sym}^k(\mathbb R^4)
=
\bigoplus_{p=0}^{k}
\operatorname{Sym}^{p}(\mathbb R^3)
\odot e_4^{\odot(k-p)}.
$$

各组的维度为

$$
\dim \operatorname{Sym}^{p}(\mathbb R^3)
= \binom{p+2}{2},
$$

其总维度满足

$$
\sum_{p=0}^{k}\binom{p+2}{2}
= \binom{k+3}{3}.
$$

按照空间因子数量从 $k$ 到 $0$ 排列, $\rho_k(R,t)$ 是分块上三角矩阵,
对角块依次为

$$
\boxed{
\operatorname{Sym}^{k}R,\,
\operatorname{Sym}^{k-1}R,\,
\ldots,\,
\operatorname{Sym}^{1}R,\,
1.
}
\tag{6}
$$

非对角块由 $R$ 和 $t$ 决定, 其平移次数等于对应分块之间的次数差.
最高阶项来自齐次坐标的 $k$ 次幂:

$$
e_4^{\odot k}
\longmapsto
(t+e_4)^{\odot k}.
$$

其中包含最高次项 $t^{\odot k}$, 以及所有更低次的平移项.

更进一步, $\rho_k$ 包含逐层嵌套的低阶结构. 空间张量子空间
$\operatorname{Sym}^k(\mathbb R^3)$ 在整个群作用下保持不变,
并且存在短正合列

$$
\boxed{
0 \longrightarrow
\operatorname{Sym}^k(\mathbb R^3)
\longrightarrow
\operatorname{Sym}^k(\mathbb R^4)
\longrightarrow
\operatorname{Sym}^{k-1}(\mathbb R^4)
\longrightarrow 0.
}
\tag{7}
$$

最后一个箭头表示取商, 所得商表示与 $\rho_{k-1}$ 等价. 因此,
高阶表示的相应右下角分块经过固定的基底缩放后, 与低一阶表示等价.

例如, 二阶表示具有 $6 + 3 + 1 = 10$ 维分块结构, 三阶表示具有
$10 + 6 + 3 + 1 = 20$ 维分块结构.
低阶结构通过非对角块与新增的高阶部分耦合,
通常不能将其理解为各阶表示的独立直和.

## 工程构造: 多重指标基底

工程上可以采用对称张量的多重指标基底, 避免直接构造完整的
$4^k \times 4^k$ 张量积矩阵.

定义基底索引集合

$$
\mathcal A_k =
\left\{
\alpha = (\alpha_1, \alpha_2, \alpha_3, \alpha_4)
\in \mathbb N^4 :
\sum_{i=1}^{4}\alpha_i = k
\right\}.
$$

每个索引对应基向量

$$
e^\alpha =
e_1^{\odot\alpha_1}
\odot e_2^{\odot\alpha_2}
\odot e_3^{\odot\alpha_3}
\odot e_4^{\odot\alpha_4}.
$$

共有 $\binom{k+3}{3}$ 个基向量. 以下采用未归一化的对称单项式基底;
不同的对称张量归一化只会造成与群元素无关的固定换基.

记 $\varepsilon_i$ 为第 $i$ 个单位多重指标. 由于

$$
X(t)e_i = 0 \quad (i = 1, 2, 3),
\qquad
X(t)e_4 = \sum_{i=1}^{3} t_i e_i,
$$

诱导平移生成元可以直接写为

$$
\boxed{
N_k(t)e^\alpha =
\alpha_4
\sum_{i=1}^{3}
t_i e^{\alpha-\varepsilon_4+\varepsilon_i},
\qquad \alpha_4 > 0.
}
\tag{8}
$$

当 $\alpha_4 = 0$ 时, $N_k(t)e^\alpha = 0$. 因此, $N_k(t)$
在多重指标基底下是稀疏矩阵.

旋转矩阵 $D_k(R)$ 可以通过对 $D_0(R) = \operatorname{diag}(R, 1)$
做同样的对称幂构造得到. 最后利用式 (5) 计算 $\rho_k(R,t)$.

***伪代码***

``` python
def build_basis(k):
    # All nonnegative multi-indices alpha with sum(alpha) = k.
    basis = all_multi_indices(total_degree=k, num_variables=4)
    index = {alpha: i for i, alpha in enumerate(basis)}
    return basis, index

def sym_power_matrix(A, k, basis, index):
    # Construct Sym^k(A) in the unnormalized symmetric monomial basis.
    n = len(basis)
    M = zeros(n, n)

    for col, alpha in enumerate(basis):
        # Each basis vector e_j is mapped to A @ e_j.
        # Expand the resulting product of linear forms.
        poly = {zero_multi_index(4): 1}

        for j in range(4):
            linear = {
                unit_multi_index(i, 4): A[i, j]
                for i in range(4)
            }

            for _ in range(alpha[j]):
                poly = multiply_sparse_polynomials(poly, linear)

        for beta, coeff in poly.items():
            M[index[beta], col] = coeff

    return M

def build_rho_k(R, t, k):
    basis, index = build_basis(k)
    n = len(basis)

    # Construct the induced translation generator N_k(t).
    N = zeros(n, n)

    for col, alpha in enumerate(basis):
        q = alpha[3]

        if q == 0:
            continue

        for i in range(3):
            beta = (
                alpha
                - unit_multi_index(3, 4)
                + unit_multi_index(i, 4)
            )

            N[index[beta], col] += q * t[i]

    # Construct the rotation part D_k(R).
    D0 = block_diag(R, 1)
    D = sym_power_matrix(D0, k, basis, index)

    # exp(N) = sum_{r=0}^k N^r / r!.
    E = identity(n)
    power = identity(n)

    for r in range(1, k + 1):
        power = power @ N
        E += power / factorial(r)

    return E @ D
```

其中 `multiply_sparse_polynomials` 表示稀疏多项式乘法,
`unit_multi_index(i, 4)` 表示四维多重指标中第 `i` 位为 `1` 的单位指标,
伪代码中的下标从 `0` 开始.

也可以直接构造

``` python
H = block_matrix(R, t)
rho = sym_power_matrix(H, k, basis, index)
```

作为简单的参考实现, 用于检查生成元实现是否一致.

实际工程中, $D_k(R)$ 只依赖旋转矩阵, 而 $N_k(t)$ 关于平移向量线性且稀疏.
若需要反复计算相同阶数的表示, 可以预先固定多重指标基底与索引映射,
避免每次重新构造.

## 用于 attention 的配置

当每个 attention head 的通道维度为 $d_{\mathrm{head}}$ 时,
可以通过不同阶表示的直和构造混合表示:

$$
\boxed{
\rho_{\mathrm{head}}(R,t)
=
\bigoplus_{k=1}^{K}
\left(I_{m_k} \otimes \rho_k(R,t)\right),
\qquad
d_{\mathrm{head}}
=
\sum_{k=1}^{K}m_k\binom{k+3}{3}.
}
\tag{9}
$$

其中 $m_k$ 是第 $k$ 阶对称幂的副本数. 每个副本使用同一群元素,
但在各自的对称张量空间中作用.

例如, 64 维 head 可以采用

$$
\rho_3 \oplus 2\rho_2 \oplus 6\rho_1,
$$

因为 $20 + 2 \times 10 + 6 \times 4 = 64$. 该配置包含最高三阶平移项,
并同时保留不同阶数的表示副本.
